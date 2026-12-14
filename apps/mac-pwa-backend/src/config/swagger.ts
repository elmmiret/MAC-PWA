import swaggerJSDoc from 'swagger-jsdoc';

const options: swaggerJSDoc.Options = {
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'Martorell Atlètic Club PWA API',
            version: '1.0.0',
            description: 'API REST per a la gestió del la PWA del Martorell Atlètic Club'
        },
        servers: [
            {
                url: 'http://localhost:3000',
                description: 'Servidor local de desenvolupament'
            }
        ],
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: 'http',
                    scheme: 'bearer',
                    bearerFormat: 'JWT',
                    description: 'Introdueix el token de Firebase.',
                },
            },
            schemas: {
                GoogleLoginDTO: {
                    type: 'object',
                    required: ['firebaseToken'],
                    properties: {
                        firebaseToken: {
                            type: 'string',
                            description: 'Firebase ID token obtingut després d\'iniciar sessió amb Google.',
                        },
                    },
                },
                SetAdminDTO: {
                    type: 'object',
                    required: ['firebaseUid'],
                    properties: {
                        firebaseUid: {
                            type: 'string',
                            description: 'Firebase UID de l\'usuari que es vol promoure a administrador.',
                        },
                    },
                },
                RegistrarUsuariDTO: {
                    type: 'object',
                    required: ['numeroSoci', 'emailPrincipal', 'dataNaixement', 'nom', 'cognom1', 'cognom2', 'iban'],
                    properties: {
                        numeroSoci: { type: 'string', description: 'Número de soci (únic)' },
                        emailPrincipal: { type: 'string' },
                        dataNaixement: { type: 'string', format: 'date', description: 'Data de naixement (AAAA-MM-DD)' },
                        nom: { type: 'string' },
                        cognom1: { type: 'string' },
                        cognom2: { type: 'string' },
                        iban: { type: 'string', description: "IBAN de l'usuari o del tutor legal" },
                        tutor: {
                            type: 'object',
                            nullable: true,
                            description: 'Dades del tutor legal (obligatòries si l\'usuari és menor d\'edat)',
                            properties: {
                                nomTutor: { type: 'string' },
                                tipusDocumentTutor: { type: 'string', enum: ['DNI', 'NIF'] },
                                numeroDocumentTutor: { type: 'string' },
                            },
                        },
                    },
                },
                UpdateUsuariDTO: {
                    type: 'object',
                    properties: {
                        entrenador: { type: 'boolean', description: "Marca l'usuari com a entrenador." },
                        emailSecundari: { type: 'string', nullable: true },
                        telefonPrincipal: { type: 'string', nullable: true },
                        telefonSecundari: { type: 'string', nullable: true },
                        sexe: { type: 'string', enum: ['M', 'F'], nullable: true },
                        dataNaixement: { type: 'string', format: 'date-time', nullable: true },
                        LocalitatNaixement: { type: 'string', nullable: true },
                        numeroLlicencia: { type: 'string', nullable: true },
                        adreca: { type: 'string', nullable: true },
                        codiPostal: { type: 'string', nullable: true },
                        poblacio: { type: 'string', nullable: true },
                        tipusDocument: { type: 'string', enum: ['DNI', 'NIF'], nullable: true },
                        numeroDocument: { type: 'string', nullable: true },
                        nomTutor: { type: 'string', nullable: true },
                        tipusDocumentTutor: { type: 'string', enum: ['DNI', 'NIF'], nullable: true },
                        numeroDocumentTutor: { type: 'string', nullable: true },
                        numAbPatronat: { type: 'integer', nullable: true },
                        dataInscripcio: { type: 'string', format: 'date-time', nullable: true },
                        dataBaixa: { type: 'string', format: 'date-time', nullable: true },
                        dataAltaProva: { type: 'string', format: 'date-time', nullable: true },
                        iban: { type: 'string', nullable: true },
                    },
                },
                CreateQuotaConfigDTO: {
                    type: 'object',
                    required: ['nom', 'tipus', 'preuBase', 'categoriaId'],
                    properties: {
                        nom: { type: 'string' },
                        tipus: { type: 'string', enum: ['LLICENCIA', 'ACTIVITAT', 'COMPETICIO', 'SOCI'] },
                        preuBase: { type: 'number', format: 'float' },
                        categoriaId: { type: 'string' },
                    },
                },
                DeleteQuotaConfigsDTO: {
                    type: 'object',
                    required: ['ids'],
                    properties: {
                        ids: { type: 'array', items: { type: 'string' } },
                    },
                },
                UpdateQuotaConfigDTO: {
                    type: 'object',
                    properties: {
                        nom: { type: 'string' },
                    },
                },
                AddTemporadesQuotaConfigDTO: {
                    type: 'object',
                    required: ['temporadesAplicada'],
                    properties: {
                        temporadesAplicada: {
                            type: 'array',
                            minItems: 1,
                            items: { type: 'string', pattern: '^\\d{4}-\\d{4}$' },
                        },
                    },
                },
                RemoveTemporadesQuotaConfigDTO: {
                    type: 'object',
                    required: ['temporadesAplicada'],
                    properties: {
                        temporadesAplicada: {
                            type: 'array',
                            minItems: 1,
                            items: { type: 'string', pattern: '^\\d{4}-\\d{4}$' },
                        },
                    },
                },
                CreateCategoriaDTO: {
                    type: 'object',
                    required: ['tipus', 'diesActivitat'],
                    properties: {
                        tipus: { type: 'string', enum: ['SUB_8', 'SUB_10', 'SUB_12', 'SUB_14', 'SUB_16', 'SUB_18', 'SUB_20', 'SUB_23', 'SENIOR', 'MASTER', 'G_A_S', 'INDIVIDUAL', 'NO_ATLETA'] },
                        diesActivitat: {
                            type: 'array',
                            description: "Dies de la setmana. No distingeix majuscules ni minuscules (p. ex. «DimeCres» és valid) i sempre es desen en ordre canonical (dilluns, dimarts, dimecres, dijous, divendres).",
                            items: { type: 'string', enum: ['DILLUNS', 'DIMARTS', 'DIMECRES', 'DIJOUS', 'DIVENDRES'] },
                        },
                        horaEntrada: { type: 'string', format: 'date-time', nullable: true },
                        horaSortida: { type: 'string', format: 'date-time', nullable: true },
                        detalls: { type: 'string', nullable: true },
                    },
                },
                UpdateCategoriaDTO: {
                    type: 'object',
                    properties: {
                        diesActivitat: {
                            type: 'array',
                            description: "Dies de la setmana. No distingeix majuscules ni minuscules (p. ex. «DimeCres» és valid) i sempre es desen en ordre canonical (dilluns, dimarts, dimecres, dijous, divendres).",
                            items: { type: 'string', enum: ['DILLUNS', 'DIMARTS', 'DIMECRES', 'DIJOUS', 'DIVENDRES'] },
                        },
                        horaEntrada: { type: 'string', format: 'date-time', nullable: true },
                        horaSortida: { type: 'string', format: 'date-time', nullable: true },
                        detalls: { type: 'string', nullable: true },
                    },
                },
                SetCategoriaDTO: {
                    type: 'object',
                    required: ['usuariIds'],
                    properties: {
                        usuariIds: { type: 'array', items: { type: 'string' }, minItems: 1 },
                    },
                },
                CreatePagamentsByCategoriesDTO: {
                    type: 'object',
                    required: ['categoriaIds'],
                    properties: {
                        categoriaIds: { type: 'array', items: { type: 'string' } },
                    },
                },
                CombinacioFaltantDTO: {
                    type: 'object',
                    description: 'Combinació de tipus de quota i categoria sense quota config activa.',
                    properties: {
                        categoriaId: { type: 'string', format: 'uuid' },
                        categoriaTipus: { type: 'string', example: 'SUB_20' },
                        tipus: { type: 'string', enum: ['LLICENCIA', 'ACTIVITAT', 'COMPETICIO', 'SOCI'] },
                    },
                },
                ResumCategoriaDTO: {
                    type: 'object',
                    description: 'Resum d\'una categoria amb quota config activa.',
                    properties: {
                        categoriaId: { type: 'string', format: 'uuid' },
                        categoriaTipus: { type: 'string', example: 'SUB_20' },
                        quotaConfigId: { type: 'string', format: 'uuid' },
                        quotaConfigNom: { type: 'string' },
                        preuBase: { type: 'number', format: 'float' },
                        numUsuaris: { type: 'integer', description: 'Usuaris no administradors als que se\'ls generarà un pagament.' },
                    },
                },
                PagamentsPreviewResponseDTO: {
                    type: 'object',
                    properties: {
                        tipus: { type: 'string', enum: ['LLICENCIA', 'ACTIVITAT', 'COMPETICIO', 'SOCI'] },
                        combinacionsFaltants: { type: 'array', items: { $ref: '#/components/schemas/CombinacioFaltantDTO' } },
                        resum: { type: 'array', items: { $ref: '#/components/schemas/ResumCategoriaDTO' } },
                    },
                },
                UpdatePagamentsEstatDTO: {
                    type: 'object',
                    description: "Es pot indicar una llista d'ids o bé uns filtres. Amb els filtres l'acció s'aplica a tots els pagaments que els compleixen, encara que no estiguin carregats a la llista.",
                    properties: {
                        ids: { type: 'array', items: { type: 'string' } },
                        filtres: { $ref: '#/components/schemas/PagamentsPaginatsFiltersDTO' },
                    },
                },
                DeletePagamentsDTO: {
                    type: 'object',
                    description: "Es pot indicar una llista d'ids o bé uns filtres. Amb els filtres s'eliminen tots els pagaments que els compleixen.",
                    properties: {
                        ids: { type: 'array', items: { type: 'string' } },
                        filtres: { $ref: '#/components/schemas/PagamentsPaginatsFiltersDTO' },
                    },
                },
                PagamentsPaginatsFiltersDTO: {
                    type: 'object',
                    description: 'Filtres del llistat paginat de pagaments.',
                    properties: {
                        cerca: { type: 'string' },
                        categoriaId: { type: 'string', format: 'uuid' },
                        tipus: { type: 'string', enum: ['LLICENCIA', 'ACTIVITAT', 'COMPETICIO', 'SOCI'] },
                        estat: { type: 'string', enum: ['PENDENT', 'PAGAT', 'CANCELAT'] },
                        preuMinim: { type: 'number' },
                        preuMaxim: { type: 'number' },
                        dataCreacioInici: { type: 'string', example: '2026-01-01' },
                        dataCreacioFi: { type: 'string', example: '2026-12-31' },
                        dataPagamentInici: { type: 'string', example: '2026-01-01' },
                        dataPagamentFi: { type: 'string', example: '2026-12-31' },
                        vencuts: { type: 'boolean', description: 'Només els pagaments el venciment dels quals ja ha passat.' },
                        usuariId: { type: 'string', format: 'uuid', description: 'Només els pagaments de l’usuari amb aquest id.' },
                    },
                },
                PagamentResponseDTO: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        preu: { type: 'number', format: 'float' },
                        estat: { type: 'string', enum: ['PENDENT', 'PAGAT', 'CANCELAT'] },
                        dataPagament: { type: 'string', format: 'date-time', nullable: true },
                        dataLimit: { type: 'string', format: 'date-time' },
                        motiu: { type: 'string', description: "Motiu del pagament (tipus de quota i categoria). No inclou la data de generació: consta a createdAt." },
                        usuariId: { type: 'string' },
                        quotaConfigId: { type: 'string' },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                    },
                },
                MePagamentResponseDTO: {
                    type: 'object',
                    properties: {
                        preu: { type: 'number', format: 'float' },
                        estat: { type: 'string', enum: ['PENDENT', 'PAGAT', 'CANCELAT'] },
                        dataPagament: { type: 'string', format: 'date-time', nullable: true },
                        dataLimit: { type: 'string', format: 'date-time' },
                        motiu: { type: 'string', description: "Motiu del pagament (tipus de quota i categoria). No inclou la data de generació: consta a createdAt." },
                        createdAt: { type: 'string', format: 'date-time', description: 'Data de creació del pagament.' },
                    },
                },
                PagamentListResponseDTO: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        preu: { type: 'number', format: 'float' },
                        estat: { type: 'string', enum: ['PENDENT', 'PAGAT', 'CANCELAT'] },
                        dataPagament: { type: 'string', format: 'date-time', nullable: true },
                        dataLimit: { type: 'string', format: 'date-time' },
                        motiu: { type: 'string', description: "Motiu del pagament (tipus de quota i categoria). No inclou la data de generació: consta a createdAt." },
                        usuariId: { type: 'string' },
                        usuariNumeroSoci: { type: 'string', nullable: true, description: "Número de soci de l'usuari del pagament." },
                        usuariEmail: { type: 'string', description: "Correu principal de l'usuari del pagament." },
                        usuariNom: { type: 'string', nullable: true, description: "Nom i cognoms de l'usuari del pagament." },
                        quotaConfigId: { type: 'string' },
                        quotaConfigNom: { type: 'string', description: 'Nom de la quota config assignada al pagament.' },
                        quotaConfigTipus: { type: 'string', enum: ['LLICENCIA', 'ACTIVITAT', 'COMPETICIO', 'SOCI'] },
                        categoriaId: { type: 'string' },
                        categoriaTipus: { type: 'string', description: 'Categoria de la quota config del pagament.' },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                    },
                },
                PaginatedPagamentsResponseDTO: {
                    type: 'object',
                    required: ['data', 'nextCursor', 'total'],
                    properties: {
                        data: {
                            type: 'array',
                            items: { $ref: '#/components/schemas/PagamentListResponseDTO' },
                        },
                        nextCursor: { type: 'string', nullable: true },
                        total: { type: 'integer' },
                    },
                },
                CategoriaResponseDTO: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        tipus: { type: 'string' },
                        anyNaixement: { type: 'array', items: { type: 'integer' } },
                        diesActivitat: { type: 'array', items: { type: 'string' } },
                        horaEntrada: { type: 'string', format: 'date-time', nullable: true },
                        horaSortida: { type: 'string', format: 'date-time', nullable: true },
                        detalls: { type: 'string', nullable: true },
                        usuaris: { type: 'array', items: { type: 'object' } },
                        numUsuarisNoAdmin: { type: 'integer', description: "Nombre d'usuaris de la categoria que no són administradors." },
                        rankings: { type: 'array', items: { type: 'object' } },
                        quotaConfigs: { type: 'array', items: { type: 'object' } },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                    },
                },
                MeCategoriaResponseDTO: {
                    type: 'object',
                    properties: {
                        tipus: { type: 'string' },
                        anyNaixement: { type: 'array', items: { type: 'integer' } },
                        diesActivitat: { type: 'array', items: { type: 'string' } },
                        horaEntrada: { type: 'string', format: 'date-time', nullable: true },
                        horaSortida: { type: 'string', format: 'date-time', nullable: true },
                        detalls: { type: 'string', nullable: true },
                    },
                },
                UsuariResponseDTO: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        firebaseUid: { type: 'string', nullable: true },
                        numeroSoci: { type: 'string', nullable: true },
                        entrenador: { type: 'boolean' },
                        admin: { type: 'boolean' },
                        usuariFamiliarId: { type: 'string', nullable: true },
                        emailPrincipal: { type: 'string' },
                        imatgePerfil: { type: 'string', nullable: true },
                        emailSecundari: { type: 'string', nullable: true },
                        telefonPrincipal: { type: 'string', nullable: true },
                        telefonSecundari: { type: 'string', nullable: true },
                        nom: { type: 'string', nullable: true },
                        cognom1: { type: 'string', nullable: true },
                        cognom2: { type: 'string', nullable: true },
                        sexe: { type: 'string', enum: ['M', 'F'], nullable: true },
                        dataNaixement: { type: 'string', format: 'date-time', nullable: true },
                        LocalitatNaixement: { type: 'string', nullable: true },
                        numeroLlicencia: { type: 'string', nullable: true },
                        adreca: { type: 'string', nullable: true },
                        codiPostal: { type: 'string', nullable: true },
                        poblacio: { type: 'string', nullable: true },
                        tipusDocument: { type: 'string', enum: ['DNI', 'NIF'], nullable: true },
                        numeroDocument: { type: 'string', nullable: true },
                        nomTutor: { type: 'string', nullable: true },
                        tipusDocumentTutor: { type: 'string', enum: ['DNI', 'NIF'], nullable: true },
                        numeroDocumentTutor: { type: 'string', nullable: true },
                        numAbPatronat: { type: 'integer', nullable: true },
                        dataInscripcio: { type: 'string', format: 'date-time', nullable: true },
                        dataBaixa: { type: 'string', format: 'date-time', nullable: true },
                        dataAltaProva: { type: 'string', format: 'date-time', nullable: true },
                        iban: { type: 'string', nullable: true },
                        categoriaId: { type: 'string', nullable: true },
                        pagamentIds: { type: 'array', items: { type: 'string' } },
                        pagamentsPendents: { type: 'integer', description: 'Nombre de pagaments en estat PENDENT.' },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                    },
                },
                UsuarisPaginatsFiltersDTO: {
                    type: 'object',
                    description: 'Filtres aplicables al llistat paginat d\'usuaris.',
                    properties: {
                        categoriaId: { type: 'string', format: 'uuid', description: 'Només usuaris de la categoria indicada.' },
                        cerca: { type: 'string', maxLength: 100, description: 'Text lliure (nom, cognoms o número de soci).' },
                        entrenador: { type: 'boolean', description: 'true només retorna entrenadors.' },
                        dataInscripcioInici: { type: 'string', format: 'date', nullable: true },
                        dataInscripcioFi: { type: 'string', format: 'date', nullable: true },
                        dataBaixaInici: { type: 'string', format: 'date', nullable: true },
                        dataBaixaFi: { type: 'string', format: 'date', nullable: true },
                        dataAltaProvaInici: { type: 'string', format: 'date', nullable: true },
                        dataAltaProvaFi: { type: 'string', format: 'date', nullable: true },
                    },
                },
                QuotaConfigResponseDTO: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        tipus: { type: 'string', enum: ['LLICENCIA', 'ACTIVITAT', 'COMPETICIO', 'SOCI'] },
                        nom: { type: 'string' },
                        preuBase: { type: 'number' },
                        temporadesAplicada: { type: 'array', items: { type: 'string' } },
                        activa: { type: 'boolean' },
                        categoria: { type: 'string', nullable: true, description: 'Id de la Categoria associada.' },
                        categoriaTipus: { type: 'string', nullable: true, description: 'Tipus de la Categoria associada (per exemple, SUB_20).' },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                    },
                },
                QuotaConfigsPaginatsFiltersDTO: {
                    type: 'object',
                    description: 'Filtres aplicables al llistat paginat de QuotaConfig.',
                    properties: {
                        activa: { type: 'string', enum: ['actives', 'inactives', 'all'], description: 'Filtra per estat.' },
                        categoriaId: { type: 'string', format: 'uuid', description: 'Només quotes de la categoria indicada.' },
                        tipus: { type: 'string', enum: ['LLICENCIA', 'ACTIVITAT', 'COMPETICIO', 'SOCI'] },
                        nom: { type: 'string', nullable: true, description: 'Text buscat dins del nom de la quota.' },
                        temporada: { type: 'string', example: '2024-2025', nullable: true },
                        preuMinim: { type: 'number', nullable: true },
                    },
                },
                PaginatedQuotaConfigsResponseDTO: {
                    type: 'object',
                    required: ['data', 'nextCursor', 'total'],
                    properties: {
                        data: {
                            type: 'array',
                            items: { $ref: '#/components/schemas/QuotaConfigResponseDTO' },
                        },
                        nextCursor: {
                            type: 'string',
                            nullable: true,
                            description: "Cursor per demanar la pàgina següent; null si no hi ha més resultats.",
                        },
                        total: {
                            type: 'integer',
                            description: "Total de QuotaConfig que compleixen el filtre.",
                        },
                    },
                },
                PaginatedUsuarisResponseDTO: {
                    type: 'object',
                    required: ['data', 'nextCursor', 'total'],
                    properties: {
                        data: {
                            type: 'array',
                            items: { $ref: '#/components/schemas/UsuariResponseDTO' },
                        },
                        nextCursor: {
                            type: 'string',
                            nullable: true,
                            description: "Cursor per demanar la pàgina següent; null si no hi ha més resultats.",
                        },
                        total: {
                            type: 'integer',
                            description: "Total d'usuaris no administradors.",
                        },
                    },
                },
                MeUsuariResponseDTO: {
                    type: 'object',
                    properties: {
                        numeroSoci: { type: 'string', nullable: true },
                        entrenador: { type: 'boolean' },
                        usuariFamiliarId: { type: 'string', nullable: true },
                        emailPrincipal: { type: 'string' },
                        imatgePerfil: { type: 'string', nullable: true },
                        emailSecundari: { type: 'string', nullable: true },
                        telefonPrincipal: { type: 'string', nullable: true },
                        telefonSecundari: { type: 'string', nullable: true },
                        nom: { type: 'string', nullable: true },
                        cognom1: { type: 'string', nullable: true },
                        cognom2: { type: 'string', nullable: true },
                        sexe: { type: 'string', enum: ['M', 'F'], nullable: true },
                        dataNaixement: { type: 'string', format: 'date-time', nullable: true },
                        LocalitatNaixement: { type: 'string', nullable: true },
                        numeroLlicencia: { type: 'string', nullable: true },
                        adreca: { type: 'string', nullable: true },
                        codiPostal: { type: 'string', nullable: true },
                        poblacio: { type: 'string', nullable: true },
                        tipusDocument: { type: 'string', enum: ['DNI', 'NIF'], nullable: true },
                        numeroDocument: { type: 'string', nullable: true },
                        nomTutor: { type: 'string', nullable: true },
                        tipusDocumentTutor: { type: 'string', enum: ['DNI', 'NIF'], nullable: true },
                        numeroDocumentTutor: { type: 'string', nullable: true },
                        numAbPatronat: { type: 'integer', nullable: true },
                        dataInscripcio: { type: 'string', format: 'date-time', nullable: true },
                        dataBaixa: { type: 'string', format: 'date-time', nullable: true },
                        dataAltaProva: { type: 'string', format: 'date-time', nullable: true },
                        iban: { type: 'string', nullable: true },
                    },
                },
                CreateProvaDTO: {
                    type: 'object',
                    required: ['nom'],
                    properties: {
                        nom: { type: 'string' },
                    },
                },
                DeleteProvasDTO: {
                    type: 'object',
                    required: ['ids'],
                    properties: {
                        ids: { type: 'array', items: { type: 'string' }, minItems: 1 },
                    },
                },
                ProvaResponseDTO: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        nom: { type: 'string' },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                    },
                },
                CreateRankingDTO: {
                    type: 'object',
                    required: ['nom', 'sexe', 'categoriaId', 'provaId'],
                    properties: {
                        nom: { type: 'string' },
                        sexe: { type: 'string', enum: ['M', 'F'] },
                        categoriaId: { type: 'string' },
                        provaId: { type: 'string' },
                    },
                },
                UpdateRankingDTO: {
                    type: 'object',
                    properties: {
                        nom: { type: 'string' },
                    },
                },
                RankingResponseDTO: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        nom: { type: 'string' },
                        sexe: { type: 'string', enum: ['M', 'F'] },
                        categoriaId: { type: 'string' },
                        provaId: { type: 'string' },
                        atletaRankingIds: { type: 'array', items: { type: 'string' } },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                    },
                },
                CreateAtletaRankingDTO: {
                    type: 'object',
                    required: ['usuariId', 'rankingId', 'localitatMarca', 'dataMarca', 'marca'],
                    properties: {
                        usuariId: { type: 'string' },
                        rankingId: { type: 'string' },
                        localitatMarca: { type: 'string' },
                        dataMarca: { type: 'string', format: 'date-time' },
                        marca: { type: 'string' },
                    },
                },
                UpdateAtletaRankingDTO: {
                    type: 'object',
                    properties: {
                        localitatMarca: { type: 'string' },
                        dataMarca: { type: 'string', format: 'date-time' },
                        marca: { type: 'string' },
                    },
                },
                AtletaRankingResponseDTO: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        localitatMarca: { type: 'string' },
                        dataMarca: { type: 'string', format: 'date-time' },
                        marca: { type: 'string' },
                        usuariId: { type: 'string' },
                        rankingId: { type: 'string' },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                    },
                },
            },
        },
    },
    apis: ['./src/routes/*.ts'] // Ruta als fitxers on es troben les definicions de les rutes
};

export const swaggerSpec = swaggerJSDoc(options);
