const express = require('express');
const openapiSpec = require('../openapi');

const router = express.Router();

router.get('/about', (req, res) => {
  res.status(200).json({
    name: 'Deepak Modi',
    email: 'deepakmodi8676@gmail.com',
    'my features': {
      'Note Versioning':
        'Every create and update snapshots the note into note_versions. GET /notes/{id}/history returns the full timeline (owner only), and POST /notes/{id}/restore/{version} reverts the note to a prior version while preserving newer versions in history. Chose this because permanent overwrites are a major UX failure in note apps - Google Docs, Notion, and Linear all preserve history for exactly this reason.',
      'Soft Delete with Trash':
        'DELETE /notes/{id} marks the note with deleted_at instead of removing the row. GET /notes/trash lists trashed notes (owner only), and POST /notes/{id}/restore brings them back. Deleted notes are excluded from GET /notes, GET /notes/{id}, and sharing. Chose this because the spec\'s DELETE was destructive and irreversible - the same reason Gmail and Drive default to a trash flow rather than hard-delete.',
    },
  });
});

router.get('/openapi.json', (req, res) => {
  res.status(200).json(openapiSpec);
});

module.exports = router;
