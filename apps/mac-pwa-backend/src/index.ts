import express from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './config/swagger.js';
import authRoutes from './routes/auth.routes.js';
import usuariRoutes from './routes/usuari.routes.js'
import categoriaRoutes from './routes/categoria.routes.js';
import quotaConfigRoutes from './routes/quotaConfig.routes.js';
import pagamentRoutes from './routes/pagament.routes.js';
import remesaRoutes from './routes/remesa.routes.js';
import configuracioClubRoutes from './routes/configuracioClub.routes.js';
import provaRoutes from './routes/prova.routes.js';
import rankingRoutes from './routes/ranking.routes.js';
import atletaRankingRoutes from './routes/atletaRanking.routes.js';
import imatgeRoutes from './routes/imatge.routes.js';
import noticiaRoutes from './routes/noticia.routes.js';

const app = express();
app.use(cors());
app.use(express.json());

// Ruta de la interfície de Swagger
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// La raíz apunta a la documentación de la API
app.get('/', (_req, res) => res.redirect('/api-docs'));

// Endpoint de salud: lo consulta la plataforma de hosting (Render, Koyeb…) para
// saber si el servicio está vivo. Devuelve un 200 sin tocar la base de datos.
app.get('/health', (_req, res) => {
    res.status(200).json({ ok: true });
});

// Definició de les rutes de l'API
app.use('/api/categories', categoriaRoutes);
app.use('/api/quotaConfigs', quotaConfigRoutes);
app.use('/api/pagaments', pagamentRoutes);
app.use('/api/remeses', remesaRoutes);
app.use('/api/configuracioClub', configuracioClubRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/usuaris', usuariRoutes);
app.use('/api/provas', provaRoutes);
app.use('/api/rankings', rankingRoutes);
app.use('/api/atletaRankings', atletaRankingRoutes);
app.use('/api/imatges', imatgeRoutes);
app.use('/api/noticies', noticiaRoutes);


// El port el fixa la plataforma de hosting (Render, Koyeb…): si no n'hi ha,
// es fa servir el 3000 del desenvolupament local.
const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => {
    console.log(`Servidor funcionant al port ${port}`);
    console.log(`Documentació Swagger a /api-docs`);
});
