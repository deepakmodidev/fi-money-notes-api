const express = require('express');
const { query, withTransaction } = require('../db');
const { requireAuth } = require('../auth/middleware');
const {
  noteCreateSchema,
  noteUpdateSchema,
  shareSchema,
  formatZodError,
} = require('../validators');

const router = express.Router();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(v) {
  return typeof v === 'string' && UUID_RE.test(v);
}

function serializeNote(row) {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function serializeTrashedNote(row) {
  return {
    ...serializeNote(row),
    deleted_at: row.deleted_at,
  };
}

function serializeVersion(row) {
  return {
    version: row.version,
    title: row.title,
    content: row.content,
    edited_by: row.edited_by,
    created_at: row.created_at,
  };
}

router.use(requireAuth);

// GET /notes — active notes owned by the user
router.get('/', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id, title, content, created_at, updated_at
       FROM notes
       WHERE owner_id = $1 AND deleted_at IS NULL
       ORDER BY updated_at DESC`,
      [req.userId]
    );
    return res.status(200).json(result.rows.map(serializeNote));
  } catch (err) {
    next(err);
  }
});

// GET /notes/trash — soft-deleted notes (owner only)
router.get('/trash', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id, title, content, created_at, updated_at, deleted_at
       FROM notes
       WHERE owner_id = $1 AND deleted_at IS NOT NULL
       ORDER BY deleted_at DESC`,
      [req.userId]
    );
    return res.status(200).json(result.rows.map(serializeTrashedNote));
  } catch (err) {
    next(err);
  }
});

// GET /notes/:id — owner or sharee can read (active only)
router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      return res.status(404).json({ message: 'Note not found' });
    }

    const result = await query(
      `SELECT n.id, n.title, n.content, n.created_at, n.updated_at, n.owner_id, n.deleted_at,
              EXISTS (
                SELECT 1 FROM note_shares s
                WHERE s.note_id = n.id AND s.shared_with_user_id = $2
              ) AS is_shared
       FROM notes n
       WHERE n.id = $1`,
      [id, req.userId]
    );

    if (result.rowCount === 0 || result.rows[0].deleted_at !== null) {
      return res.status(404).json({ message: 'Note not found' });
    }

    const row = result.rows[0];
    const hasAccess = row.owner_id === req.userId || row.is_shared;
    if (!hasAccess) {
      return res.status(403).json({ message: 'You do not have access to this note' });
    }

    return res.status(200).json(serializeNote(row));
  } catch (err) {
    next(err);
  }
});

// GET /notes/:id/history — version history (owner only)
router.get('/:id/history', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      return res.status(404).json({ message: 'Note not found' });
    }

    const noteResult = await query('SELECT owner_id FROM notes WHERE id = $1', [id]);
    if (noteResult.rowCount === 0) {
      return res.status(404).json({ message: 'Note not found' });
    }
    if (noteResult.rows[0].owner_id !== req.userId) {
      return res.status(403).json({ message: 'Only the owner can view note history' });
    }

    const versions = await query(
      `SELECT version, title, content, edited_by, created_at
       FROM note_versions
       WHERE note_id = $1
       ORDER BY version DESC`,
      [id]
    );
    return res.status(200).json(versions.rows.map(serializeVersion));
  } catch (err) {
    next(err);
  }
});

// POST /notes — create a note (also seeds version 1)
router.post('/', async (req, res, next) => {
  try {
    const parsed = noteCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json(formatZodError(parsed.error));
    }
    const { title, content } = parsed.data;

    const created = await withTransaction(async (client) => {
      const noteInsert = await client.query(
        `INSERT INTO notes (owner_id, title, content)
         VALUES ($1, $2, $3)
         RETURNING id, title, content, created_at, updated_at`,
        [req.userId, title, content]
      );
      const note = noteInsert.rows[0];

      await client.query(
        `INSERT INTO note_versions (note_id, version, title, content, edited_by)
         VALUES ($1, 1, $2, $3, $4)`,
        [note.id, title, content, req.userId]
      );

      return note;
    });

    return res.status(201).json(serializeNote(created));
  } catch (err) {
    next(err);
  }
});

// PUT /notes/:id — owner only; snapshots prior version before updating
router.put('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      return res.status(404).json({ message: 'Note not found' });
    }

    const parsed = noteUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json(formatZodError(parsed.error));
    }
    const { title, content } = parsed.data;

    const updated = await withTransaction(async (client) => {
      const existing = await client.query(
        `SELECT id, owner_id, title, content, deleted_at
         FROM notes WHERE id = $1 FOR UPDATE`,
        [id]
      );
      if (existing.rowCount === 0 || existing.rows[0].deleted_at !== null) {
        return { status: 404, body: { message: 'Note not found' } };
      }
      if (existing.rows[0].owner_id !== req.userId) {
        return { status: 403, body: { message: 'Only the owner can update this note' } };
      }

      // Determine next version number, then snapshot the NEW state
      const versionResult = await client.query(
        `SELECT COALESCE(MAX(version), 0) + 1 AS next_version
         FROM note_versions WHERE note_id = $1`,
        [id]
      );
      const nextVersion = versionResult.rows[0].next_version;

      const updateResult = await client.query(
        `UPDATE notes
         SET title = $1, content = $2, updated_at = NOW()
         WHERE id = $3
         RETURNING id, title, content, created_at, updated_at`,
        [title, content, id]
      );

      await client.query(
        `INSERT INTO note_versions (note_id, version, title, content, edited_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, nextVersion, title, content, req.userId]
      );

      return { status: 200, body: serializeNote(updateResult.rows[0]) };
    });

    return res.status(updated.status).json(updated.body);
  } catch (err) {
    next(err);
  }
});

// DELETE /notes/:id — owner only; soft delete
router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      return res.status(404).json({ message: 'Note not found' });
    }

    const existing = await query(
      'SELECT owner_id, deleted_at FROM notes WHERE id = $1',
      [id]
    );
    if (existing.rowCount === 0 || existing.rows[0].deleted_at !== null) {
      return res.status(404).json({ message: 'Note not found' });
    }
    if (existing.rows[0].owner_id !== req.userId) {
      return res.status(403).json({ message: 'Only the owner can delete this note' });
    }

    await query('UPDATE notes SET deleted_at = NOW() WHERE id = $1', [id]);
    return res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// POST /notes/:id/share — owner only
router.post('/:id/share', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      return res.status(404).json({ message: 'Note not found' });
    }

    const parsed = shareSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json(formatZodError(parsed.error));
    }
    const { share_with_email } = parsed.data;

    const noteResult = await query(
      'SELECT owner_id, deleted_at FROM notes WHERE id = $1',
      [id]
    );
    if (noteResult.rowCount === 0 || noteResult.rows[0].deleted_at !== null) {
      return res.status(404).json({ message: 'Note not found' });
    }
    if (noteResult.rows[0].owner_id !== req.userId) {
      return res.status(403).json({ message: 'Only the owner can share this note' });
    }

    const userResult = await query(
      'SELECT id, email FROM users WHERE email = $1',
      [share_with_email]
    );
    if (userResult.rowCount === 0) {
      return res.status(404).json({ message: 'No user found with that email' });
    }

    const targetUser = userResult.rows[0];
    if (targetUser.id === req.userId) {
      return res.status(400).json({ message: 'Cannot share a note with yourself' });
    }

    await query(
      `INSERT INTO note_shares (note_id, shared_with_user_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [id, targetUser.id]
    );

    return res.status(200).json({ message: `Note shared with ${targetUser.email}` });
  } catch (err) {
    next(err);
  }
});

// POST /notes/:id/restore — un-trash (owner only)
router.post('/:id/restore', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      return res.status(404).json({ message: 'Note not found' });
    }

    const existing = await query(
      'SELECT owner_id, deleted_at FROM notes WHERE id = $1',
      [id]
    );
    if (existing.rowCount === 0) {
      return res.status(404).json({ message: 'Note not found' });
    }
    if (existing.rows[0].owner_id !== req.userId) {
      return res.status(403).json({ message: 'Only the owner can restore this note' });
    }
    if (existing.rows[0].deleted_at === null) {
      return res.status(400).json({ message: 'Note is not in trash' });
    }

    const result = await query(
      `UPDATE notes
       SET deleted_at = NULL, updated_at = NOW()
       WHERE id = $1
       RETURNING id, title, content, created_at, updated_at`,
      [id]
    );
    return res.status(200).json(serializeNote(result.rows[0]));
  } catch (err) {
    next(err);
  }
});

// POST /notes/:id/restore/:version — revert to a prior version (owner only)
router.post('/:id/restore/:version', async (req, res, next) => {
  try {
    const { id, version } = req.params;
    if (!isUuid(id)) {
      return res.status(404).json({ message: 'Note not found' });
    }
    const versionNum = parseInt(version, 10);
    if (!Number.isInteger(versionNum) || versionNum < 1) {
      return res.status(400).json({ message: 'Invalid version number' });
    }

    const restored = await withTransaction(async (client) => {
      const existing = await client.query(
        'SELECT owner_id, deleted_at FROM notes WHERE id = $1 FOR UPDATE',
        [id]
      );
      if (existing.rowCount === 0 || existing.rows[0].deleted_at !== null) {
        return { status: 404, body: { message: 'Note not found' } };
      }
      if (existing.rows[0].owner_id !== req.userId) {
        return { status: 403, body: { message: 'Only the owner can restore versions' } };
      }

      const versionResult = await client.query(
        `SELECT title, content FROM note_versions
         WHERE note_id = $1 AND version = $2`,
        [id, versionNum]
      );
      if (versionResult.rowCount === 0) {
        return { status: 404, body: { message: 'Version not found' } };
      }
      const { title, content } = versionResult.rows[0];

      const nextVersionResult = await client.query(
        `SELECT COALESCE(MAX(version), 0) + 1 AS next_version
         FROM note_versions WHERE note_id = $1`,
        [id]
      );
      const nextVersion = nextVersionResult.rows[0].next_version;

      const updateResult = await client.query(
        `UPDATE notes
         SET title = $1, content = $2, updated_at = NOW()
         WHERE id = $3
         RETURNING id, title, content, created_at, updated_at`,
        [title, content, id]
      );

      await client.query(
        `INSERT INTO note_versions (note_id, version, title, content, edited_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, nextVersion, title, content, req.userId]
      );

      return { status: 200, body: serializeNote(updateResult.rows[0]) };
    });

    return res.status(restored.status).json(restored.body);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
