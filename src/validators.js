const { z } = require('zod');

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email format').max(254),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const noteCreateSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(255),
  content: z.string().max(100000).default(''),
});

const noteUpdateSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(255),
  content: z.string().max(100000).default(''),
});

const shareSchema = z.object({
  share_with_email: z.string().trim().toLowerCase().email('Invalid email format'),
});

function formatZodError(err) {
  return {
    message: 'Validation failed',
    errors: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
  };
}

module.exports = {
  credentialsSchema,
  noteCreateSchema,
  noteUpdateSchema,
  shareSchema,
  formatZodError,
};
