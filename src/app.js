const express = require('express');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');
const healthRoutes = require('./routes/health.routes');
const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const projectRoutes = require('./routes/project.routes');
const notFoundHandler = require('./middlewares/notFoundHandler');
const errorHandler = require('./middlewares/errorHandler');

const app = express();

app.use(express.json());

/**
 * @openapi
 * /:
 *   get:
 *     tags:
 *       - Root
 *     summary: API root
 *     responses:
 *       200:
 *         description: OK
 */
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Project Management API',
    version: '1.0.0',
  });
});

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/api-docs.json', (req, res) => {
  res.json(swaggerSpec);
});

app.use('/health', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/projects', projectRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
