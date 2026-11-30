module.exports = {
  '/api/**': {
    target: process.env.KENEYASO_API_TARGET || 'http://127.0.0.1:8080',
    secure: false,
  },
};
