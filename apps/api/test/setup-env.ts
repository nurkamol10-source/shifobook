/**
 * Tests must never send Telegram messages or spin up BullMQ workers. Queues are
 * still created lazily for enqueue assertions but no background consumer runs.
 */
process.env.JOBS_WORKERS_ENABLED = 'false';
process.env.TELEGRAM_SEND_ENABLED = 'false';
process.env.NODE_ENV = 'test';
