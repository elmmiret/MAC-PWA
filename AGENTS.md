# Repository Guide

## Layout

- Root `package.json` defines an npm workspace with `apps/*` and `packages/*`.
- `mac-pwa-frontend/` is the runnable React 19 + TypeScript + Vite app; its entrypoints are `src/main.tsx` and `src/App.tsx`.
- `mac-pwa-backend/` is an Express 5 + TypeScript backend. Its entrypoint is `src/index.ts` and it uses Prisma (PostgreSQL), Firebase Admin, and Swagger. Code is organized under `src/routes/`, `src/controllers/`, `src/services/`, `src/repositories/`, `src/interfaces/`, `src/config/`, `src/middlewares/`, and `src/utils/`.
- `packages/shared/` contains shared DTOs/types consumed by both the frontend and the backend (`main: src/index.ts`).

## Commands

From root:

- `npm run dev:all` starts both the backend and frontend dev servers concurrently with `concurrently`.

From `mac-pwa-frontend/`:

- `npm run dev` starts the Vite development server with HMR.
- `npm run lint` runs ESLint over the frontend.
- `npm run build` runs `tsc -b` and then creates the Vite production build in `dist/`.
- `npm run preview` serves the existing production build; build first.

From `mac-pwa-backend/`:

- `npm run dev` starts the server with `tsx watch src/index.ts`.
- `npm run build` compiles TypeScript with `tsc`.
- `npm run start` runs the compiled server from `dist/src/index.js`.
- `npm run set-admin-claim` runs `scripts/set-admin-claim.ts`.
- `npm test` runs all the tests with the Node test runner (`node --import tsx --test --test-concurrency=1 "tests/**/*.test.ts"`). No extra dependency is needed: `tsx` is already a dev dependency.
- `npm run test:unit` runs only the pure-function tests (`tests/sepa/` and `tests/unit/`).
- `npm run test:integration` runs the tests that need a database. They are **skipped unless `TEST_DATABASE_URL` points to an empty test database** (they never touch the development one):
  ```bash
  createdb mac_pwa_test
  TEST_DATABASE_URL='postgresql://admin_mac:Password123!@localhost:5433/mac_pwa_test?schema=public' npm run test:integration
  ```
- The integration tests run **sequentially** (`--test-concurrency=1`): they share the same database, and the remittance preview does not filter by category, so a test running in parallel would see the receipts of another test.
- `postinstall` runs `prisma skills sync` and `prisma generate` when dependencies are installed.

## Backend specifics

- Prisma uses `prisma.config.ts` to load `DATABASE_URL` from `.env`; the `datasource` block in `schema.prisma` does **not** contain a hardcoded URL.
- **The `pg` deprecation warning (`Calling client.query() when the client is already executing a query`)**: it comes from the Prisma query engine, which loads the relations of an `include` **in parallel**; inside a transaction all those queries share the same `pg` connection, so two of them reach it at the same time. `pg` queues them and warns that in `pg@9` it will be a hard error. `src/config/prisma.ts` therefore uses `PrismaPgSerialitzat` (a subclass of `PrismaPg`): the transactions it creates chain their queries in a promise chain, so the connection only runs one query at a time. Outside the transactions nothing changes (the pool gives a different connection to each query, so the parallelism is correct there).
- Migrations already exist under `apps/mac-pwa-backend/prisma/migrations/`. Use `npx prisma migrate dev --name <name>` for schema changes, not `db push`. **Migrations are run by the user, never by the agent.**
- **The Firebase credential** (`src/config/firebase.ts`) is built with `cert()` but **its Google client is replaced** by a `JWT` client of `google-auth-library`:
  - `cert()` must be kept: firebase-admin only recognises the *service account* type of credential, and from it depend the `projectId`, the service account email and, above all, the **local signing** of the custom tokens (`setCustomUserClaims`, `createCustomToken`). A hand-written `Credential` would fall back to the Google Cloud **IAM signing API**, which is not enabled in the club's project.
  - `cert()` obtains its client with `GoogleAuth.fromJSON()`, a **deprecated** API that prints a deprecation warning on the console every time an access token is requested. The `JWT` constructor does the same job without the warning, so `credential.getGoogleAuth()` is overridden to return it.
  - `projectId` and `serviceAccountId` are passed to `initializeApp()` explicitly: the token verifier needs the project id to check the token's audience (`payload.aud`) and the signer needs the service account email.
  - `google-auth-library` is a **direct dependency** of the backend (it was already installed as a transitive one of `firebase-admin`).
- **Firebase Storage** (the images of the club: the news covers and the club's logo):
  - The Storage client is **not** the one of firebase-admin (`getStorage()`): it builds its own `GoogleAuth` with the deprecated `credentials` option and the library writes a deprecation warning to the server console. `src/config/storage.ts` creates `@google-cloud/storage` directly with `googleAuthClient` (`src/config/firebase.ts`), a `GoogleAuth` that wraps the service account's `JWT` (no `credentials` option, so no warning). `@google-cloud/storage` is a **direct dependency** of the backend for this reason.
  - `src/config/storage.ts` resolves the bucket **lazily** (`getBucket()`): the server starts even if the Storage is not configured, and only the image requests fail. The bucket comes from the `FIREBASE_STORAGE_BUCKET` environment variable, because the service account JSON **does not have the `storage_bucket` field** (`getStorage(app).bucket(name)` is the way to set it explicitly).
  - `src/config/firebase.ts` exports the `firebaseApp` instance, so that the Storage can be attached to the same app as the Auth.
  - `src/services/imidges.service.ts` validates the file (**JPEG, PNG or WebP**, **≤ 5 MB**) and uploads it with a **UUID** as its name (the original name is never exposed in the URL). The only folders it can write to are `noticies/` and `club/`: `prefixPermes()` rejects any other path, so the service can never touch an object outside the club's folders.
  - The public URL is `https://firebasestorage.googleapis.com/v0/b/<bucket>/o/<path>?alt=media`: the bucket is configured with **public read** (`allow read: if true`) and only the service account (the backend) can write.
  - `POST /api/imatges` (**admin only**) receives the file with `multer` **in memory** (`memoryStorage()`: the file never touches the server's disk) and returns `{ url, path }`. The `path` is what allows deleting the file later. `DELETE /api/imatges` (**admin only**) deletes it.
  - The `fileFilter` of `multer` and the wrapper of the route turn a `MulterError` (file too large, wrong type) into a **HTTP 400 with a Catalan message**, instead of Express's default error page.
  - The frontend (`src/lib/imatges.ts`) **resizes and compresses the image before uploading it** (max. 1600 px, JPEG 0,85) with a `<canvas>`: a 4 MB phone photo becomes a few hundred KB. `createImageBitmap` is used when available, with an `<img>` fallback for old Safari.
- `Usuari.numeroSoci` (`String? @unique`) is the **identifier of a user in the app**: it is unique, it is **mandatory when registering** and the frontend uses it (not `emailPrincipal`) to identify and select users. It is nullable only for users registered before it existed (the admin).
- `POST /api/usuaris/register` (`adminOnly`) is the **only** way to register a user: it creates the user, assigns the official category and saves the legal tutor's data **in a single transaction** (`UsuariRepository.createWithCategory`). The old `POST /api/auth/register` (and `AuthService.registrarUsuari`, `AuthService.mapRegisterDTOToPrisma`, its `CategoriaRepository` dependency, the shared `RegisterUsuariDTO` and its Swagger schema) **has been removed**: the new endpoint does everything the old one did, plus the tutor and the IBAN.
  - It requires `numeroSoci` (unique), `emailPrincipal`, `nom`, `cognom1`, `cognom2`, `dataNaixement` (AAAA-MM-DD) and `iban`.
  - `numeroSoci` must be unique: a duplicate answers HTTP 400 (`Ja existeix un usuari amb el número de soci «X».`). The service checks it before creating and also translates the Prisma `P2002` error.
  - `iban` is mandatory and is **only checked for being empty** (no format validation).
  - The official category is assigned from the birth year (`CategoriaRepository.findByBirthYear`, only the `SUB_*` categories); if no category matches, the user is created without one.
  - If the user is **under 18** (`isMinor()` in `apps/mac-pwa-backend/src/utils/age.ts`, computed with today's date in `Europe/Madrid`), the `tutor` object (`nomTutor`, `emailTutor`, `tipusDocumentTutor`, `numeroDocumentTutor`) is **mandatory** and the `iban` is the tutor's.
- `numeroSoci` is **read-only in the frontend**: it appears in the user details (`USUARI_FIELDS`) but it is not part of `UsuariEditForm`'s `EDIT_FIELDS`.
- Swagger schemas are manually maintained in `src/config/swagger.ts`. Adding a DTO to `shared` does **not** automatically expose it in Swagger.
- Shared DTO imports use a `.js` extension (e.g., `'./dtos/usuari.dto.js'`) because the backend compiles with NodeNext module resolution.

## The SEPA data model (payments and remittances)

The model was extended to support SEPA Core remittances (`pain.008.001.02`). The naming follows the project conventions (camelCase, `createdAt`/`updatedAt`), not the snake_case of the specification.

- **`TEstat`** (state of a `Pagament`) is now `PENDENT | EN_REMESA | PAGAT | RETORNAT | ANULLAT`. The old `CANCELAT` value was **renamed** to `ANULLAT` (same meaning) and `EN_REMESA`/`RETORNAT` were added.
- **`TMetodePagament`** (`SEPA | EFECTIU | BIZUM | TRANSFERENCIA`) is the payment method of a receipt (`Pagament.metodePagament`) and the default method of a user (`Usuari.metodePagamentDefecte`, default `SEPA`).
- **`TTipusSequencia`** (`RCUR | OOFF | FRST | FNAL`) is the `SeqTp` of a receipt inside a remittance (`Pagament.tipusSequencia`) and the default of a quota (`QuotaConfig.tipusSequenciaDefecte`, default `RCUR`).
- **`TEstatRemesa`** (`GENERADA | ENVIADA | CONCILIADA | ANULLADA`) is the state of a `Remesa`.
- **`Usuari`** gained the SEPA bank data: `metodePagamentDefecte`, `nomTitularCompte` (70), `dniTitularCompte` (20), `idMandat` (35, unique) and `dataSignaturaMandat` (`@db.Date`). `iban` is now `VarChar(34)`.
  - `idMandat` is filled by the PostgreSQL sequence `Usuari_idMandat_seq` (default `dbgenerated(nextval(...))`): a short counter that the administrator can edit (e.g. `587-2`). **The sequence must exist in the database** (it is created by the migration, which the user runs).
  - The registration (`POST /api/usuaris/register`) fills the bank data by default: the holder is the user (or the legal tutor if they are a minor) and the signature date is the registration date.
- **`QuotaConfig`** gained `tipusSequenciaDefecte`.
- **`Pagament`** gained `concepte` (the former `motiu`, now `VarChar(140)` and the text the member sees on the bank statement), `metodePagament`, `tipusSequencia`, `periodeFacturacio` (20), `numeroIntent` (1), `idExtremAExtrem` (35, unique, the `EndToEndId`), `motiuRetorn` (255), `retornatEl`, `remesaId` (nullable FK to `Remesa`) and `pagamentReintentatId` (nullable self FK).
  - The unique index `(usuariId, quotaConfigId, periodeFacturacio, numeroIntent)` is the **idempotency guarantee** of the generation: a period cannot be billed twice.
  - `dataPagament` is the `pagat_el` of the specification and `createdAt` its `creat_el`.
- **`Remesa`** is a new model (one XML file): `idMissatge` (35, unique, the `MsgId`), `nom` (120), `dataCobrament` (`@db.Date`), `estat`, `importTotal` (the `CtrlSum`), `nombrePagaments` (the `NbOfTxs`), `enviatEl` and `conciliatEl`.
- **`ConfiguracioClub`** is a new model with a **single row**: the SEPA creditor of the club (`nomPresentador`, `idPresentador`, `nomCreditor`, `paisCreditor`, `adrecaCreditor`, `ibanCreditor`, `bicCreditor`, `idCreditorSepa`, `nomCreditorFinal`, `idCreditorFinal`, `apuntamentAgrupat`).
- The lengths of the SEPA identifiers are in `apps/mac-pwa-backend/src/config/sepa.ts` (`MAX_SEPA_ID_LENGTH` = 35, `MAX_IBAN_LENGTH` = 34, …).
- The generation endpoint (`POST /api/pagaments/byCategories/{type}`) now requires `periodeFacturacio` in the body.

## The rankings model (Prova, Ranking and AtletaRanking)

- **`TProva`** (`prisma/schema.prisma`) is the new enum of the athletics test types: `CURSES_PISTA`, `CURSES_FORA_PISTA`, `SALTS`, `LLANÇAMENTS` and `COMBINADES`.
  - `Prova.tipus` is **required** when a probe is created: it is what decides how its marks are stored and ordered.
  - `Ranking.tipus` is **inherited from its `Prova`** (the client never sends it and it is not editable): `RankingService.validateCreate()` returns the probe's type and the service copies it.
- **`AtletaRanking.marca` is a number** (`Int`), not free text. The **canonical unit depends on the type of the ranking's probe**:
  - `CURSES_PISTA` / `CURSES_FORA_PISTA` → **centiseconds** (1'23"45 = 8345).
  - `SALTS` / `LLANÇAMENTS` → **centimetres** (2,35 m = 235).
  - `COMBINADES` → **points** (3500).
  - This is what makes the ordering possible in SQL: the lower time goes first in the races (`asc`) and the bigger distance or score goes first in the rest (`desc`).
- **`AtletaRanking.dataMarca` is a date without time** (`@db.Date`), so it can be compared with "today" without the time of the day interfering.
- **`Ranking` has `@@unique([provaId, categoriaId, sexe])`**: a probe and a category can have **at most two rankings**, one per sex. The old rule ("a category cannot have more rankings than the number of probes") was **removed**: it contradicted this one.
- **Deleting a `Ranking` deletes its `AtletaRanking`** (`onDelete: Cascade`), which is what the Swagger already promised.
- The rules of an athlete (`AtletaRankingService.validateCreate()`) are **kept**: the athlete must be in a competitive category (RT3), his sex must be **the same** as the ranking's (RT4) and his category must be **the same or higher** than the ranking's (RT5: a `SENIOR` can be in a `SUB_16` ranking because he did the mark a while ago, but a `SUB_12` cannot).
- The **date of the mark** (`dataMarca`) is a date without time and it **cannot be later than today** (`todayInAppTimeZone()`): neither when the athlete is created nor when it is edited.
- A **`Prova` with rankings cannot be deleted**: the service answers with `No es pot eliminar la prova «X» perquè té N ranking(s) associats. Cal eliminar-los primer.` (the foreign key of `Ranking.provaId` is restrictive).

## The kernel of the marks (backend)

The pure functions of the marks live in `apps/mac-pwa-backend/src/utils/ranking/marca.ts` and are covered by `tests/unit/marca.test.ts`:

- `parseMarca(tipus, valor)` translates the mark **written by the user** into the canonical value of the type, and throws an error with the expected format when it is wrong:
  - **Times** (`CURSES_PISTA`, `CURSES_FORA_PISTA`): `1'23"45` (minutes, seconds and hundredths). The colon is accepted as the minutes separator (`1:23.45`) and the dot or the comma as the hundredths separator. A time without minutes is `23"45`.
  - **Distances** (`SALTS`, `LLANÇAMENTS`): metres with at most two decimals (`2,35` → 235 cm). The unit (`2,35 m`) is accepted.
  - **Points** (`COMBINADES`): a whole number (`3500`).
- `formatMarca(tipus, marca)` is the reverse: the canonical value is written with the format of the type (`1'23"45`, `2,35`, `3500`). It is what `AtletaRankingResponseDTO.marcaFormatada` returns.
- `direccioOrden(tipus)` returns the order of the athletes: `asc` in the races (the best time is the smallest) and `desc` in the rest (the best result is the biggest).
- `unitatMarca(tipus)` and `formatEsperat(tipus)` give the unit (`m`, `p`) and an example of the expected format (for the error messages and the help of the form).
- The **canonical value is an integer**, which is what makes the order possible in SQL: `AtletaRanking.marca` is an `Int` and the athletes of a ranking are ordered by it.
- The labels of the types live in `apps/mac-pwa-backend/src/config/prova-tipos.ts` (`PROVA_TIPUS_LABELS`, `PROVA_TIPUS_VALORS`): the `shared` package only exports types.

## The paginated rankings endpoints

- `GET /api/rankings/paginated` (**authenticated**, it is declared **before** `GET /:id`): the rankings of the page, paginated and filtered. It returns `PaginatedRankingsResponseDTO` (`{ data, nextCursor, total }`) with `RankingListResponseDTO` rows (the name, the sex, the type, the category, the probe and `numAtletes`, the number of athletes).
  - The filters are `nom` (partial, case-insensitive), `categoriaId` (UUID), `sexe` (`M`/`F`) and `tipus` (`TProva`).
  - The cursor is the `Ranking.nom` (unique) and the order is by `nom`: the same pattern as the quota configs.
- `GET /api/atletaRankings/paginated` (**authenticated**): the athletes of a ranking, paginated and filtered. It returns `PaginatedAtletaRankingsResponseDTO` with `AtletaRankingListResponseDTO` rows (the athlete's number, name and surnames, the locality, the date, the mark and its formatted version).
  - The `rankingId` is **mandatory**: without it there is no way to know the order of the marks (`AtletaRankingService.obtenirAtletaRankingsPaginats()` answers «Cal indicar el ranking dels atletes.»).
  - The filters are `cerca` (the full name of the athlete: every word has to appear in the name or the surnames), `localitat` (partial) and the `dataMarcaInici`/`dataMarcaFi` range.
  - The cursor is **composite** (`marca` + `id`, in base64url: `encodeAtletaCursor()`): the mark is not unique and the order depends on the type of the probe (`asc` in the races, `desc` in the rest).
- `GET /api/provas/paginated` (**admin only**): the probes of the page. It returns `PaginatedProvasResponseDTO` with `ProvaListResponseDTO` rows (the name, the type and `numRankings`). The filters are `nom` (partial) and `tipus`; the cursor is the `Prova.nom`.
- The filter parsers live in `src/services/rankingFilters.service.ts`, `src/services/atletaRankingFilters.service.ts` and `src/services/provaFilters.service.ts`: the same shape as the other filter services (`SIMPLE_FILTERS` + `buildXxxWhere()`).
- An invalid or out-of-filter cursor answers HTTP 400 (`InvalidCursorError`), so the client restarts the list from the first page.

## The rankings page

- `RankingsPage` (`/rankings`, **accessible to admins and non-admins**) lists the rankings with the **generic pagination hook** (`src/hooks/useInfiniteList.ts`) on `GET /api/rankings/paginated`.
  - The filters live in the URL (`/rankings?nom=Salt&sexe=M&tipus=SALTS&categoriaId=…`): the text search is debounced (300 ms) and the filters are part of the query key, so changing them resets the pagination.
  - The panel has three groups (*Cerca*, *Categoria i sexe* and *Prova*): the name, the category and the sex, and the type of the probe.
  - The **category filter is only shown to admins**: `GET /api/categories` is an admin endpoint, so a non-admin cannot list the categories. The list itself shows the category in a readable way (`categoriaTipus`) to everybody.
  - The table shows the ranking, the category, the probe, the type, the sex and the number of athletes (`numAtletes`, centred); below `xl` it becomes a card list.
  - The **athletes are opened with a button in the first column of the row** (the shared `AtletesIconButton`, a group of people), not with the name: the name is plain text. For admins, the edit pencil sits **to the left** of that button.
- `RankingAtletesDialog` (`src/components/rankings/RankingAtletesDialog.tsx`) shows the athletes of a ranking: the same generic hook on `GET /api/atletaRankings/paginated` (with the mandatory `rankingId`), the filters are **local state of the dialog** (the name of the athlete, the locality and the range of dates of the mark) and the rows show the **athlete** (the column is called *Atleta*), the **formatted mark** (`marcaFormatada`), the date and the locality.
  - The column is called **«Atleta»**, not «Número de soci». The admins see the member number (with the full name below) and the rest of the members **only see the full name**: the backend does not even send the `numeroSoci` to a non-admin (`obtenirAtletaRankingsPaginats({ isAdmin })` → `numeroSoci: null`).
  - The order is the one of the backend: the best mark first (`asc` in the races, `desc` in the rest).
- The labels of the types live in `src/lib/rankings-filters.ts` (`PROVA_TIPUS_LABELS`, `PROVA_TIPUS_VALORS`, `RANKING_SEXE_LABELS`): the `shared` package only exports types, and the backend has its own copy in `src/config/prova-tipos.ts`.
- The filter state of the athletes is in `src/lib/atleta-rankings-filters.ts` (`buildAtletaRankingsApiQuery`, `countActiveAtletaRankingsFilters`).

## The administration of the rankings

- The **admin buttons** of the rankings page are the *Proves* dialog and *Nou ranking* (in the header), and the pencil and the trash (in every row of the table and of the mobile card). The non-admins only see the list and the athletes.
- `RankingDialog` (`src/components/rankings/RankingDialog.tsx`) creates and edits a ranking:
  - **Create**: the name, the sex, the category and the probe. Only the **competitive** categories are offered (the `CATEGORIES_OFICIALS` of `src/lib/categorias.ts`): the backend rejects the rest.
  - **Edit**: only the **name** can be changed: the category, the probe and the sex are the identity of the ranking and the backend only accepts the name (`PATCH /api/rankings/{id}`).
  - The **type** of the ranking is never sent: the backend copies it from the probe.
- `AtletaRankingDialog` (`src/components/rankings/AtletaRankingDialog.tsx`) adds and edits a mark:
  - The athlete is searched **only by the member number** (`GET /api/usuaris/allUsuaris/paginated?numeroSociCerca=…&limit=100`, a partial match: `1` finds the `1`, the `11` and the `201`, and never a user that only has a `1` in their name) and the results show the number, the name, the category and the sex: the admin can check the rules (RT3, RT4) before choosing.
  - The **mark is written in the format of the type** (`1'23"45`, `2,35`, `3500`): the frontend validates it (`isValidMarca()` in `src/lib/rankings-filters.ts`, a copy of the backend's `parseMarca()`) and the backend translates it to the canonical value.
  - The date of the mark cannot be later than today (the frontend and the backend check it).
- `ProvesDialog` (`src/components/rankings/ProvesDialog.tsx`) manages the probes: the paginated list (the name, the type and the number of rankings), the creation (the name and the type) and the deletion.
  - The **name of a probe is unique**: a duplicate answers HTTP 400 with `Ja existeix una prova amb el nom «X».` (the service translates the Prisma `P2002` error, like the quota configs do).
  - The trash of a probe with rankings is **disabled**, with the reason in its accessible name: the backend rejects the deletion (`No es pot eliminar la prova «X» perquè té N ranking(s) associats.`).
  - A probe cannot be edited: the backend has no `PATCH` for it (as with the categories, its `tipus` is part of its identity).
- The **delete of a ranking** also deletes its athletes (the `ON DELETE CASCADE` of the schema), so the confirmation says how many marks are lost.
- The `ConfirmDialog` of the delete of an athlete is a **sibling** of the athletes dialog (not a child): a `<dialog>` inside another `<dialog>` depends on the inertness rules of the top layer.
- The mutations of the rankings invalidate `invalidateRankingsDependents()` (`src/lib/queryClient.ts`): it invalidates `['rankings']`, `['atletaRankings']` and `['provas']` with `refetchType: 'all'`. The athletes list also depends on the users, so `invalidateUsuarisDependents()` invalidates `['atletaRankings']` too.

## The news model (Noticia)

- **`Noticia`** (`prisma/schema.prisma`): `titol` (160), `text` (text lliure), `portada` (URL de la imatge de portada, pot ser `null`) i `imatges` (array d'URLs, com a molt **5**), a més de `id`, `createdAt` i `updatedAt`. Les imatges viuen al **Storage de Firebase**: a la base de dades només se'n desa l'URL.
- El model **no té cap camp de data propi**: el filtre per data i l'ordre del llistat es fan sobre `createdAt` (la data de publicació és la de creació).
- **L'ordre del llistat és del més recent al més antic** (`createdAt desc, id desc`) i el cursor és el compost `createdAt + id` (`encodeNoticiaCursor()`, com els pagaments i les remeses).
- Els **DTOs** són a `packages/shared/src/dtos/noticia.dto.ts`: `NoticiaResponseDTO` (amb el text i les imatges), `NoticiaListResponseDTO` (la fila: títol, portada, nombre d'imatges i data), `PaginatedNoticiesResponseDTO`, `CreateNoticiaDTO`, `UpdateNoticiaDTO` i `NoticiesPaginatsFiltersDTO` (`dataInici` / `dataFi`).
- **L'API** (`src/routes/noticia.routes.ts`):
  - `GET /api/noticies/paginated` → **autenticat** (tots els usuaris): el llistat paginat i filtrat.
  - `GET /api/noticies/{id}` → **autenticat**: la notícia amb el text i les imatges (el diàleg de lectura).
  - `POST /api/noticies`, `PATCH /api/noticies/{id}` i `DELETE /api/noticies/{id}` → **només administradors**.
  - Els camps que no s'envien a un `PATCH` **no es toquen**.
- Les validacions són a `NoticiaService`: títol i text obligatoris (amb longitud màxima), com a molt 5 imatges i les URL han de ser `http(s)`.
- **Les imatges obsoletes s'esborren del Storage**: quan s'esborra una notícia o se'n substitueix una imatge, el servei esborra els fitxers del bucket que ja no es fan servir (`camiDeUrl()` només accepta URL del nostre bucket). Si el fitxer no es pot esborrar, s'avisa per consola però **l'operació no falla**: un fitxer orfe no afecta la notícia.
- El filtre de dates és el de `noticiaFilters.service.ts` (rang sobre `createdAt`, resoldat a `Europe/Madrid` amb `getDayRange()`), exactament igual que el de les remeses.

## The news page

- `NoticiesPage` (`/noticies`) mostra el llistat a **tots els usuaris** (l'endpoint `GET /api/noticies/paginated` és autenticat, no d'administració): la ruta no és `adminOnly`.
- Els filtres són **només el rang de dates de publicació** (sobre `createdAt`) i viuen a la URL (`/noticies?dataInici=2026-01-01&dataFi=2026-01-31`): el panell és `src/components/noticies/NoticiesFilters.tsx` amb el `DateRangeGroup` compartit.
- L'estat dels filtres, la URL i la query a l'API són a `src/lib/noticies-filters.ts` (mateix patró que la resta de llistes).
- El llistat el carrega el **hook genèric** `useInfiniteList` amb la clau `['noticies', 'infinite', userId, filters]` i la paginació compartida `InfiniteListPagination` (entitat: «notícies»).
- La taula (des de `xl`) mostra la **portada**, el títol, la data de publicació i el nombre d'imatges; per sota de `xl` es veu la mateixa informació en targetes.
  - La taula és `table-fixed` i només les columnes fixes (portada, data i nombre d'imatges) tenen amplada: la columna **«Títol» agafa sempre tot l'espai que queda**, de manera que les files ocupen sempre el mateix espai.
  - La portada és una miniatura de `h-20 w-28` a la taula i de `h-24 w-32` a les targetes del mòbil (`NoticiaThumbnail` rep la mida amb la prop `size`).
- `src/components/noticies/NoticiaThumbnail.tsx` és la miniatura de la portada: és decorativa (`alt=""`) i, si la imatge no es pot carregar, mostra un requadre buit en lloc d'una imatge trencada (és el que passa si les regles del Storage encara no permeten la lectura pública).
- L'entrada de navegació **«Notícies»** (`NewsIcon` de `src/components/icons.tsx`) **no és prioritària**: a l'administrador li cau al menú **«Més»** de la barra inferior (té vuit seccions i a un mòbil no hi caben) i als socis li cap a la barra inferior (en té quatre).

## The news reading dialog

- `NoticiaDetallDialog` (`src/components/noticies/NoticiaDetallDialog.tsx`) és el diàleg de lectura: un `<dialog>` natiu (com la resta de diàlegs de l'app) que carrega la notícia amb `useQuery` (clau `['noticies', 'detall', id]`, l'endpoint `GET /api/noticies/{id}`).
- S'obre clicant el **títol** de la fila (a la taula) o de la targeta (a sota de `xl`): el títol és un botó, no text pla.
- El cos és la **portada** (la imatge gran), el **text** (amb `whitespace-pre-line`, per respectar els salts de línia) i el **carrusel** de les imatges.
- `NoticiaCarousel` (`src/components/noticies/NoticiaCarousel.tsx`): una imatge visible, els botons **‹ ›** (desactivats als extrems), el comptador («Imatge 2 de 5», amb `aria-live="polite"`) i la navegació amb les **fletxes del teclat**. Si la imatge no es carrega, mostra un requadre buit en lloc d'una imatge trencada (l'índex de la imatge fallida es recorda, de manera que en canviar d'imatge es torna a intentar la càrrega).

## The administration of the news

- Els **botons d'administració** són: el **«Nova notícia»** a la capçalera de la pàgina (només l'admin), i el **llapis i la paperera** a la capçalera del diàleg de lectura (només l'admin). Els diàlegs de creació i d'edició són **germans** del diàleg de lectura (a la pàgina), no fills seus: un `<dialog>` dins d'un altre `<dialog>` depèn de les regles d'inertesa del top layer.
- `NoticiaDialog` (`src/components/noticies/NoticiaDialog.tsx`) crea i edita la notícia: el títol, el text (amb `whitespace-pre-line` en la lectura), la **portada** i fins a **cinc imatges**.
  - Les imatges **es pujen al Storage quan es trien** (no en desar): el frontend les comprimeix (`preparaImatge`), les puja amb `POST /api/imatges` (multipart amb `apiPostForm`) i en desa només les URL. El camp `carpeta` és `noticies`.
  - Les imatges **pujades en aquesta sessió que es treuen o que no es desen** s'esborren del Storage (`DELETE /api/imatges`): en cancel·lar el diàleg es netejen les que no venien de la notícia, perquè no quedin orfes al bucket. Les que ja hi eren **no** s'esborren en treure-les del diàleg (si es cancel·la, la notícia les ha de continuar mostrant): les esborra el backend en desar.
  - El botó de desar queda **desactivat** si falta el títol o el text, i el diàleg avisa si el backend rebutja la notícia.
- L'**esborrat** es confirma amb un `ConfirmDialog` (germà del diàleg de lectura) i avisa que també s'esborren les imatges del Storage. En esborrar la notícia, el diàleg de lectura es tanca.
- Tota mutació crida `invalidateNoticiesDependents()` (`src/lib/queryClient.ts`): invalida `['noticies']` amb `refetchType: 'all'`, de manera que es refresquen la llista i el **detall** de la notícia oberta (el prefix `['noticies']` el cobreix).

## The club logo

- `ConfiguracioClub.logotip` (`String?`) és la **URL del logotip del club** (al Storage de Firebase, carpeta `club`). El sidebar el mostra a tothom; si el club no en té, o si la imatge no es pot carregar, es mostra la lletra «M».
- El logotip es puja des del diàleg de la configuració del club (`ConfiguracioClubDialog`, només admin): el frontend el comprimeix i el puja amb `POST /api/imatges` (el camp `carpeta` val `club`) i en desa només la URL.
- `GET /api/configuracioClub/logotip` és **públic** (sense token): el logotip es veu a la pantalla d'inici de sessió, on encara no hi ha sessió. La resta de la configuració (`GET/PUT /api/configuracioClub`) sí que és **d'administració**: és el creditor SEPA i és del sol administrador.
- El logotip es mostra a la **barra lateral** i a la **pantalla d'inici de sessió**, amb el component compartit `src/components/club/ClubLogo.tsx` (la «M» és el repli quan el club no en té o la imatge no carrega).
- Quan el logotip canvia, el **backend esborra el fitxer antic del Storage** (`camiDeUrl()` + `ImatgesService.esborra`). Si el fitxer no hi és del tot, s'avisa per consola però l'operació no falla.
- L'entrada de navegació **«Perfil»** és la **última** de la barra: és la secció menys usada.

## The session survives a page reload

The session must **not** expire when the page is reloaded (`Ctrl+R`, `Ctrl+Shift+R`). Three rules make that possible:

- **`apiFetch` (`src/lib/api.ts`) only closes the session on a 401 that carried a token**: a request sent **without** a token (a public endpoint queried while the session is still being restored) must never sign the user out. This was the actual bug: the logo query of the sidebar fired before Firebase restored the session, the backend answered 401 and the session was destroyed.
- **`AuthContext` uses `getIdToken()` without forcing a refresh**: the SDK reuses its cached token and only refreshes it when it has expired, so starting the app does not depend on the network.
- **Only a 401 closes the session** (`AuthContext` and `apiFetch`). A network failure or a 5xx keeps the Firebase session and the app retries the token exchange up to 3 times (2 s apart) before showing the error on the login screen.
- The backend has the same distinction: `AuthService.iniciarSessioGoogle()` throws an `InvalidTokenError` (→ **401**) when the token is not a valid Google sign-in, and the controller answers **500** for any other error (database, network). A 500 must not disconnect the user.

## The Google sign-in: redirect first, popup as an option

- The login calls **`signInWithRedirect`** (`AuthContext.loginWithGoogle`): the user leaves for Google and comes back to the app. It is the **default** because it works everywhere: the popup needs a window that the browser can block (the **standalone mode of the installed PWA**, an iframe without `allow-popups`, Firefox with Enhanced Tracking Protection, some extensions: `window.open is not a function`) and its credential relay needs **third-party cookies**, which some browsers and extensions block. With the popup, the sign-in finished on some devices and was lost on others (the popup closed right after picking the account).
- The **popup** (`AuthContext.loginWithGooglePopup`, the secondary button «Obre Google en una finestra») is the option that does **not** reload the app. If the browser does not open the window, it falls back to the redirect; if the user closes it (`auth/popup-closed-by-user`), it only shows a message (a redirect would take him to Google without asking).
- **The Firebase project needs a Hosting site deployed** (`firebase.json` + the `firebase-hosting/` folder): the Firebase Auth handler (`__/auth/handler`) requests `/__/firebase/init.json`, and without a Hosting deployment it answers **404** and the sign-in never completes.
- **The auth endpoints are served from the app's own domain** (`vercel.json` rewrites `/__/auth/*` and `/__/firebase/*` to the Firebase Hosting origin) and `VITE_FIREBASE_AUTH_DOMAIN` is the app's domain, **not** `*.firebaseapp.com`. The Firebase JS SDK always loads the auth **iframe** from the `authDomain`; if it is a third-party origin, the browser blocks it (Safari/ITP, cookies de tercers bloquejats) and the credential never arrives: the user signs in with Google, the app returns to the login page and the sign-in is lost. Serving the iframe from the same origin as the app makes it **first-party** and it works everywhere, including the **standalone mode of the installed PWA** (which has its own cookie jar: the Google account is asked for every time, but the sign-in completes).
- **The Firebase project needs a Hosting site deployed** (`firebase.json` + the `firebase-hosting/` folder): the Firebase Auth handler (`__/auth/handler`) requests `/__/firebase/init.json`, and without a Hosting deployment it answers **404** and the sign-in never completes.
- The redirect makes the page leave and come back, so `AuthProvider` calls **`getRedirectResult(firebaseAuth)`** on mount to complete the process (without it the SDK never finishes the sign-in). The `onAuthStateChanged` listener then performs the single token exchange with the backend.
- **While the redirect is being completed, the app does not navigate** (`isCompletingRedirect` in the auth context): the SDK reads the `eventId` from the URL, and a route change (the `<Navigate to="/login">` of the home route) would erase the query string and the result would be lost. `HomeRedirect` and `ProtectedRoute` show the loading skeleton instead.
- The `firebaseAuth` instance is created without persistence configuration: the default (`localStorage`) is what keeps the session alive across reloads.

## The document type of the members (DNI / NIE)

- `TDocument` (`prisma/schema.prisma`) only has two values: `DNI` and `NIE`. The old value `NIF` was **renamed** to `NIE` (migration `20261222101500_rename_nif_to_nie`: `ALTER TYPE "TDocument" RENAME VALUE 'NIF' TO 'NIE'`), because it was used for the documents of the people who do not have a DNI (the NIE, with the X/Y/Z prefix). The rename is data-preserving: the members who had `NIF` now have `NIE`.
- The **holder's document of the account** is `Usuari.dniTitularCompte` (it was `nifTitularCompte`; the column was renamed in the same migration). It is the `Id`/`PrvtId` of the debtor in the SEPA file.
- The **NIF validator** (`src/utils/sepa/nif.ts`, duplicated in `src/lib/sepa.ts` on the frontend) keeps its name and accepts a DNI, a NIE **or a company NIF (CIF)**: it validates the format of the document, not the type of the member.
- `SEPA_DEBTOR_ID_SCHEME` stays as `'NIF'`: it is the `<Issr>` tag of the SEPA standard (the scheme of the identification code of the debtor), not the document type of the member.

## The SEPA payments backend

- **The order of the routes matters**: `PATCH /api/pagaments/paid` and `PATCH /api/pagaments/canceled` are declared **before** `PATCH /api/pagaments/{id}`. Otherwise Express matches `/paid` as an `{id}` and the answer is a 404 (*El pagament no existeix*) instead of the expected one. The same rule applies to `GET /api/pagaments/paginated` before `GET /api/pagaments/:ususariId`.
- `POST /api/pagaments/byCategories/{type}` creates the receipts of the non-admin users of the given categories. The body is `{ categoriaIds, periodeFacturacio }` (**the period is mandatory**).
  - The generation is **idempotent**: a user who already has a receipt of the same period (with a state other than `ANULLAT`) is skipped and counted in `omesosJaExistents`. The unique index `(usuariId, quotaConfigId, periodeFacturacio, numeroIntent)` is the last line of defence.
  - The categories with **no active quota config are skipped** (not an error) and reported in `omesosSenseQuotaActiva`; the preview (`POST /api/pagaments/preview/{type}`, same body) lists them before generating.
  - The response is a `GeneracioPagamentsResponseDTO` (`{ creats, omesosJaExistents, omesosSenseQuotaActiva }`).
  - Each receipt gets its `EndToEndId` (`PAG` + the UUID without dashes, 35 characters) and its `concepte` (`Quota «Llicència» · SUB_20 · 2026-12`).
  - The billing period (`periodeFacturacio`) has a **closed format, `AAAA-MM`** (e.g. `2026-12`), validated by `validatePeriodeFacturacio()` in `src/utils/periodes.ts`. It is not free text on purpose: the idempotency check compares the string **literally**, so a free-text period (`2026/2027` vs `2026-12`) would let the same member be billed twice for the same month. The same validation applies to the `periodeFacturacio` filter of the paginated list (HTTP 400). The frontend duplicates the validator in `src/lib/pagaments.ts` (`isValidPeriodeFacturacio()`), because the `shared` package only exports types.
- `PATCH /api/pagaments/{id}` edits the **amount** and the **payment method** of a `PENDENT` receipt (`{ preu?, metodePagament? }`).
- `PATCH /api/pagaments/{id}/marcar-retornat` marks a `PAGAT` receipt as returned by the bank (`{ motiu? }`): it stores `retornatEl` and `motiuRetorn`, clears `dataPagament` and **keeps the `remesaId`** (the accounting trail).
- `POST /api/pagaments/{id}/reintentar` retries the collection of a returned receipt (`{ metodePagament, preu?, notaComissio?, jaPagat? }`):
  - The original must be `RETORNAT` and must not have an active retry (`PENDENT`, `EN_REMESA` or `PAGAT`).
  - The new receipt is a **new row** with its own `EndToEndId` and `numeroIntent = max + 1` (the same receipt is never sent to the bank twice), `concepte` = `Reintent - <concepte original>` and `pagamentReintentatId` pointing to the original.
- `DELETE /api/pagaments` **never deletes the receipts that already belong to a remittance** (`remesaId`): the response is `{ deleted, ambRemesa }`.
- The filters of `GET /api/pagaments/paginated` are `metodePagament`, `periodeFacturacio` and `remesaId`, plus the three **separate** text searches (see "The three text searches of the payments" below): `cerca` (the name), `numeroSoci` (the exact member number) and `referencia` (the `EndToEndId`, the reference the bank returns when a receipt is returned).

## The SEPA remittances backend

- `POST /api/remeses/preview` (body `RemesaFiltresDTO`) does **not** create anything: it splits the receipts into the ones that can enter the remittance and the ones that cannot, **with the exact reason** of each exclusion.
  - Without ids, the candidates are the `PENDENT` receipts with the `SEPA` method; with ids, the receipts are returned as they are (whatever their state) so the admin sees why each one cannot enter.
  - The reasons are centralized in `MOTIUS_EXCLUSIO` (`src/utils/sepa/elegibilitat.ts`): missing/invalid IBAN, missing holder, missing/invalid DNI/NIE, missing mandate, missing or future signature date, non-positive amount, missing `EndToEndId`, already in a remittance, not pending, not SEPA.
  - The eligibility check reuses the IBAN and NIF validators (`src/utils/sepa/iban.ts`, `src/utils/sepa/nif.ts`).
- `POST /api/remeses` (body `CreateRemesaDTO`: `nom`, `dataCobrament` + the filters) creates the remittance **in a transaction**: the remittance row is created and the receipts move to `EN_REMESA` with their `remesaId`, or nothing is created at all.
  - The `MsgId` is `buildMsgId()` (`REM` + timestamp + 12 characters) and the `CtrlSum` is computed in integer cents (`sumCents`), so the total is exact.
  - Without the club configuration (`ConfiguracioClub`) there is no remittance: the XML could not be built.
- `GET /api/remeses/paginated` returns `PaginatedRemesesResponseDTO` (`{ data, nextCursor, total }`) with the filters `estat`, `cerca` (name or `MsgId`), the `dataCobrament` range, the `createdAt` range (when the remittance was created) and the `enviatEl` range (when it was sent to the bank). The cursor is the generic timestamp cursor of `src/utils/pagination.ts` (`encodeTimestampCursor`), the same one the payments use.
- `GET /api/remeses/{id}` returns the **summary** of the remittance (`RemesaDetallDTO`, the same fields as `RemesaResponseDTO`). It does **not** return the receipts: the detail dialog lists them with the **paginated payments endpoint** (`GET /api/pagaments/paginated?remesaId=…`), so a remittance with many receipts does not have to load them all at once. The receipts are only loaded by `GET /api/remeses/{id}/xml`, which needs them to build the file.
  - `RemesaRepository.findByIdResumen()` is the query used by the summary; `findById()` (with the receipts) is only used by the XML.
- `GET /api/remeses/{id}/xml` downloads the `pain.008` file. The XML is **generated from the stored data** (the remittance, its receipts, the users' bank data and the club configuration), so the file that is sent to the bank and the one that is downloaded again are always the same. The `CreDtTm` is the creation timestamp of the remittance, not the moment of the download.
- `PATCH /api/remeses/{id}/marcar-enviada` moves the remittance from `GENERADA` to `ENVIADA` (with `enviatEl`). The receipts stay in `EN_REMESA`.
- `POST /api/remeses/{id}/anullar` moves the remittance to `ANULLADA` and **releases the receipts**: they go back to `PENDENT` and their `remesaId` is cleared, so they can be billed in another remittance. A `CONCILIADA` remittance cannot be cancelled.
- `POST /api/remeses/{id}/conciliar` (body `ConciliarRemesaDTO`) reconciles the remittance with the bank: the returned receipts go to `RETORNAT` (with `retornatEl` and `motiuRetorn`, and without `dataPagament`) and the rest go to `PAGAT` (with `dataPagament`). Only an `ENVIADA` remittance can be reconciled, and the returned receipts must belong to it.
- `GET /api/configuracioClub` and `PUT /api/configuracioClub` manage the SEPA creditor of the club (a **single row**): the presenter, the creditor, the country (ISO-3166 alpha-2), the address, the IBAN (validated and stored normalized), the BIC, the SEPA creditor id, the final creditor and the `BtchBookg` flag.

## The remittances page

- `RemesesPage` (`/remeses`, **admin only**) lists the SEPA remittances with `useInfiniteQuery` + an `IntersectionObserver` sentinel and a "Carrega més remeses" button (same page size, stale time and gc time as `PagamentsPage`).
  - The header holds the **"Configuració SEPA"** button (the club's creditor) and, to its right, **"Crea remesa"**.
  - The **status selector** (`Totes` · `Generades` · `Enviades` · `Conciliades` · `Anul·lades`) is the main filter and is rendered above the collapsible filters panel. The rest of the filters (free text and the `dataCobrament` range) live in `src/components/remeses/RemesesFilters.tsx`.
  - The filters live in the URL (`/remeses?estat=ENVIADA&cerca=Desembre`), the text search is debounced (300 ms) and the filters are part of the `useInfiniteQuery` key, so changing them resets the pagination to page 1.
  - The state is shown with an **icon** (`src/components/remeses/RemesaStatusIcon.tsx`): a blue document (generated), a green arrow (sent), a green check (reconciled) or a red cross (cancelled).
- The **actions of a remittance depend on its state** (`RemesaAccions`, in `src/pages/RemesesPage.tsx`):
  - Always: **Detall** (the dialog with its receipts) and **XML** (downloads the `pain.008` file).
  - `GENERADA`: **Envia** (`PATCH /api/remeses/{id}/marcar-enviada`).
  - `ENVIADA`: **Concilia** (the reconciliation dialog).
  - `GENERADA` or `ENVIADA`: **Anul·la** (with a `ConfirmDialog`: the receipts go back to `PENDENT`).
- The XML download uses `apiFetch` (not `apiGet`): the response is an XML file, not JSON. The blob is downloaded with a temporary object URL named `remesa-<idMissatge>.xml`.
- `RemesaCreateDialog` (`src/components/remeses/RemesaCreateDialog.tsx`) asks for the name, the collection date and, optionally, the billing period (`AAAA-MM`) and the quota type. It shows a **live preview** (`POST /api/remeses/preview`) with the receipts that would enter the remittance, the total amount and **the receipts that are left out with the exact reason** (the reasons come from the backend, so the wording is the same on both sides). The create button stays disabled while there are no eligible receipts.
- `RemesaConciliarDialog` lists the receipts of the remittance with a checkbox per receipt ("returned by the bank") and a field for the reason. The receipts that are not marked go to `PAGAT`. Above the list there is a **search box** ("Nom complet / Número de soci") that also matches the `EndToEndId`: the bank returns the reference of the receipt, so it is the fastest way to find the returned ones.
  - The list is **paginated** (`usePagamentsList` with the `remesaId` filter) and the **search is done on the server**: the three text searches (`cerca`, `numeroSoci`, `referencia`) are sent to `GET /api/pagaments/paginated`, so they filter **all** the pages of the remittance and not only the loaded ones.
  - The state of the marked receipts (`retornats`, a `Record<pagamentId, motiu>`) survives the pagination and the search, because it lives in the dialog and is keyed by receipt id.
- `RemesaDetallDialog` shows the summary of the remittance and its receipts with the **same paginated list** (`usePagamentsList` with the `remesaId` filter). The "Rebuts" count of the dialog is the **current** count of the list (`total`), not the historical `nombrePagaments` of the summary: an annulled remittance has released its receipts and the two numbers differ.
- `ConfiguracioClubDialog` manages the club's SEPA creditor (the same fields as `UpdateConfiguracioClubDTO`). The form is a **child component** that is only mounted when the configuration has loaded, so its initial state comes from the server (the `react-hooks/set-state-in-effect` rule forbids filling a form from an effect).
- Every mutation (create, send, reconcile, cancel) calls `invalidateRemesesDependents()` (`src/lib/queryClient.ts`), which invalidates `['remeses']` and `['pagaments']` with `refetchType: 'all'`. The remittance changes the state of its receipts (`PENDENT` → `EN_REMESA` → `PAGAT`/`RETORNAT`, and back to `PENDENT` when it is annulled), so **both** lists have to be refreshed; the prefix `['remeses']` also covers the detail of the remittance (`['remeses', 'detall', id]`), whose query has a `staleTime` of 5 minutes and would otherwise show the old state when the dialog is opened again.

## The billing period

- The billing period of a receipt (`Pagament.periodeFacturacio`) is a **month**: the format `AAAA-MM` (`2026-12`). It is the idempotency key of the generation, so it has to be unambiguous.
- **One receipt per (member, quota config, month)**: the same member can be billed once per month with the same quota, and once per month with **each** quota (a licence and an activity are two different receipts of the same month).
- The **exceptions** are the ones that create a new row on purpose: the `ANULLAT` receipts (they do not block a new charge) and the **retries** (`POST /api/pagaments/{id}/reintentar`, which creates a new row with `numeroIntent = max + 1`).
- The **number of attempts is always `max + 1`**, never a fixed 1: the generation asks the repository for the highest attempt of each member (`findMaxNumeroIntentPerUsuari()`) and creates the new receipt with the next one. It is **mandatory**: the unique index `(usuariId, quotaConfigId, periodeFacturacio, numeroIntent)` would reject a second receipt with attempt 1, so a member whose receipt of that month was cancelled (`ANULLAT`) would make the **whole generation fail** with a `P2002` error.
- The `temporadesAplicada` of the quota config are **not** part of the key: they are only used by the `temporada` filter of the quota configs endpoint and by the UI. What the generation does check is that the quota config is **active**.

## The SEPA end-to-end test

- `tests/integration/flux-sepa.test.ts` walks the whole administrator journey in one test: the club configuration, the generation of the receipts, the preview, the creation of the remittance, the XML, the sending, the reconciliation, a **late return** (a `PAGAT` receipt marked as returned, keeping its `remesaId`), the retry (a new receipt with `numeroIntent = 2`) and the cancellation of a remittance (the receipt goes back to `PENDENT`).
- It is the regression test of the whole system: if any of the phases breaks, this test fails.
- `tests/unit/filtres.test.ts` covers the filter parsers of the four paginated lists (the users, the payments, the remittances and the quota configs) and their validation errors. They are pure functions: no database is needed.
- `tests/integration/verificacio-sepa.test.ts` turns the **verification checklist of the specification** (`Documentació.txt`, section 7) into assertions: the length of the SEPA identifiers (≤ 35), the IBAN/NIF validators, the text cleaning, the `CtrlSum` in cents, the idempotency of the generation, the exact tags of the club's XML file, the prevention of a double inclusion in a remittance and the late return.

## The test suite (backend)

The backend has **one test file per class** (`node:test` + `node:assert/strict`, no extra dependencies) and **shared fixtures**, so that the same data is not repeated in every file:

- `tests/helpers/fixtures.ts` — the shared fixtures: the database preparation (it sets `DATABASE_URL` from `TEST_DATABASE_URL` **before** the Prisma client is loaded, because the ESM imports are evaluated before the module body), the valid bank data (`IBAN_VALID`, `DNI_VALID`, `NIE_VALID`), the birth dates, the record factories (`creaCategoria`, `creaQuota`, `creaUsuari`, `creaPagament`) and the cleanup (`neteja`), which deletes the children before the parents so that the foreign keys never block the deletion.
  - `neteja()` also removes the records that the service itself creates (with a generated id): by `numeroSociPrefix`, by `tipusCategoria` and by the category the quotas and rankings belong to.
- `tests/integration/` — one file per class:
  - `usuaris.test.ts` — `UsuariService`: registration (adult, minor with a legal guardian, the guardian as the account holder, the mandatory holder's ID/NIE, the official category by birth year), the update validation (the tutor package, the IBAN that cannot be emptied, the minor rules, the all-or-nothing bank package, the switch to SEPA, the invalid IBAN/ID, the maximum lengths, the future signature date, the coherence of the club dates), the paginated list (cursor, filters, the exclusion of administrators) and the family, coach and delete operations.
  - `categories.test.ts` — `CategoriaService`: creation (the official birth years, the normalisation of the activity days, the invalid hours, the duplicated type), the queries (the logical order of the enum), the edition, the assignment of users (including the count of the non-administrators), the deletion (blocked by the quota configs and the rankings) and the maintenance of the birth years and the assignment by age.
  - `quota-configs.test.ts` — `QuotaConfigService`: creation, edition, the seasons, the activation (which deactivates the sister quota), the deletion (blocked by the receipts) and the paginated list with its filters.
  - `auth.test.ts` — `AuthService`: the Google login (linking the account, the pre-registered user, the invalid tokens), the logout and the promotion to administrator.
  - `admin-claims.test.ts` — `AdminClaimsService`: the cache, its invalidation, the deduplication of the concurrent calls and the pagination of the Firebase users.
  - `configuracio-club.test.ts` — `ConfiguracioClubService`: the single row, the normalisation and every validation.
  - `pagaments.test.ts` — `PagamentService`: the generation, the preview, the edition, the return, the retry, the bulk actions (all or nothing), the paginated list and the detail.
  - `remeses.test.ts` — `RemesaService`: the preview, the creation, the XML, the sending, the reconciliation, the cancellation and the paginated list.
  - `flux-sepa.test.ts` and `verificacio-sepa.test.ts` — the SEPA end-to-end journeys.
  - `rankings.test.ts` — `RankingService`: the type inherited from the probe, the uniqueness of (probe, category, sex), the competitive category, the edition of the name, the deletion (with its athletes) and the paginated list (the filters and the cursor).
  - `provas.test.ts` — `ProvaService`: the creation with its type, the invalid types, the deletion (blocked by the rankings) and the paginated list.
  - `noticies.test.ts` — `NoticiaService`: la creació (títol, text i imatges), les validacions (títol o text buits, més de cinc imatges, portada que no és URL), l'edició parcial, l'esborrat, el llistat paginat (ordre del més recent al més antic, filtre per rang de dates, paginació amb cursor i cursor invalidat).
  - `atletaRankings.test.ts` — `AtletaRankingService`: the translation of the mark according to the type, the invalid formats, the date that cannot be later than today, the rules of the athlete (RT3, RT4, RT5), the order of the athletes, the edition and the paginated list (the filters and the composite cursor).
- `tests/unit/` — the pure functions: `filtres.test.ts` (the four filter parsers), `utils.test.ts` (the filter validators, the pagination, the age, the text normalisation and the zoned dates) and `periodes.test.ts`.
- `tests/sepa/` — the SEPA kernel (`amount`, `iban`, `identifiers`, `nif`, `pain008` and `text`).


## The SEPA kernel (backend)

The pure functions of the SEPA Core format live in `apps/mac-pwa-backend/src/utils/sepa/` and are covered by the unit tests in `apps/mac-pwa-backend/tests/sepa/` (`node:test`, no new dependencies):

- `identifiers.ts` — `compactUuid()` (36 → 32 characters), `base62FromUuid()` (128 bits → 22 characters), `buildEndToEndId()` (`PAG` + UUID, 35 characters), `buildMsgId()` (`REM` + `YYYYMMDDHHmmss` + 12 characters, 29), `buildPmtInfId()` (MsgId + sequence, 34), `buildMndtId()` (`MND-` + Base62, 26) and `assertSepaId()`, which is the **mandatory check that every identifier is between 1 and 35 characters**.
  - `buildMsgId()` uses the app timezone (`formatTimestampInAppTimeZone()` in `src/utils/zoned-date.ts`), so the timestamp is the club's local time.
- `text.ts` — `netejarTextSepa(text, longitudMaxima)`: strips the accents (NFD + combining marks), turns «l·l» into «ll» and «·» into a space, removes the characters outside the SEPA charset (`A-Za-z0-9 /-?:().,'+`), collapses the spaces and truncates. The characters that are removed act as word separators (so `SUB_20` becomes `SUB 20`).
- `iban.ts` — `normalizeIban()` (uppercase, no spaces) and `validarIban()` (ISO 13616 format + MOD 97-10 checksum).
- `nif.ts` — `validarNif()`: DNI, NIE and company NIF (CIF) with their control letter or digit.
- `amount.ts` — `toCents()`, `formatCents()`, `formatAmount()` and `sumCents()`: **every sum is computed in integer cents** and always printed with two decimals (`45.10`), so the `CtrlSum` of the remittance is exact.
- `xml.ts` — a minimal XML serializer (`escapeXml()`, `renderXml()`, `renderDocument()`) with two-space indentation. There is no XML dependency.
- `pain008.ts` — `buildPain008()` assembles the `pain.008.001.02` document with **the exact structure of the club's XML file**: `GrpHdr` (with `MsgId`, `CreDtTm`, `NbOfTxs`, `CtrlSum` and `InitgPty`), one `<PmtInf>` block per payment sequence (`SeqTp`), `BtchBookg`, `PmtTpInf` (`SvcLvl`/`LclInstrm`/`SeqTp`), `ReqdColltnDt`, `Cdtr`, `CdtrAcct`, `CdtrAgt`, `UltmtCdtr`, `CdtrSchmeId` and one `<DrctDbtTxInf>` per receipt (with `PmtId`, `InstdAmt`, `DrctDbtTx/MndtRltdInf`, an empty `DbtrAgt/FinInstnId`, `Dbtr` with `PrvtId/Othr/Issr=NIF`, `DbtrAcct` and `RmtInf/Ustrd`).

## Editing the SEPA bank data of a user

- The bank data is edited from the **"Dades bancàries" section** of `UsuariEditForm` (`src/components/usuaris/UsuariEditForm.tsx`), which is a second group of fields below the general ones. The fields are `metodePagamentDefecte` (a select with `METODE_PAGAMENT`), `iban`, `nomTitularCompte`, `dniTitularCompte`, `idMandat` and `dataSignaturaMandat`.
- The **IBAN and the DNI/NIE are validated while typing** (MOD 97-10 and the control letter of the DNI/NIE). The validators live in `src/utils/sepa/iban.ts` and `src/utils/sepa/nif.ts` on the backend and are **duplicated** in `src/lib/sepa.ts` on the frontend (the `shared` package only exports types, like the quota labels).
- The feedback has three tones: green (valid), red (the value was changed and it is invalid) and amber (the stored value is invalid but it has not been touched).
- `UsuariService.validateDadesBancaries()` applies the same rules on the server:
  - The lengths of the IBAN (34), the DNI/NIE (20, `MAX_DNI_LENGTH`), the holder's name (70) and the mandate id (35) are always checked.
  - The signature date of the mandate can never be in the future.
  - The **bank data package travels together**: the IBAN, the holder's name, the holder's DNI/NIE and the mandate id are either all filled in or all empty (`Les dades bancàries (IBAN, titular del compte, DNI/NIE del titular i número de mandat) s'han d'emplenar totes o cap.`). The signature date is **not** part of the package, because it can change over time.
  - The **complete account data is only required when the user switches to SEPA** (`canviaASepa`). A user that already is SEPA but still misses data (e.g. the DNI/NIE) can be edited without being blocked: the remittance preview is what excludes those receipts, with the reason.
  - The **format** of the IBAN and the DNI/NIE is checked when the value changes or when the user switches to SEPA, so old data never blocks other edits.
  - The **admin accounts are exempt** from the package rule: they only manage the club (they are never billed and they do not appear in the users list), so their bank data is irrelevant.
- The IBAN is stored **normalized** (uppercase, no spaces): `normalizeIban()` is applied both when the user is updated and when it is registered.
- The registration (`POST /api/usuaris/register`) fills the bank data by default: the holder is the user (or the legal tutor if they are a minor) and the signature date is the registration date. The **DNI/NIE of the holder is mandatory for adults** (`Cal indicar el DNI/NIE del titular del compte (el de l'usuari).`); for minors it is the tutor's document. The registration form asks for it (`UsuariRegisterDialog`) and hides it for minors (the tutor dialog collects it).
- Backend TypeScript enables `verbatimModuleSyntax`. Prisma model types (e.g., `Pagament`, `Usuari`) must be imported with `import type`; enums (e.g., `TEstat`, `TQuota`) are values and import normally.
- Admin-only endpoints follow the `[verifyFirebaseToken, isAdmin]` middleware pattern.
- Authenticated endpoints follow the `[verifyFirebaseToken]` middleware pattern.
- List endpoints added for the frontend PWA:
  - `GET /api/rankings` — authenticated users.
  - `GET /api/categories` — admin only.
  - `GET /api/quotaConfigs` — admin only.
  - `GET /api/usuaris/allUsuaris` — admin only, returns non-admin users.
  - `GET /api/usuaris/allUsuaris/paginated` — admin only, cursor-paginated non-admin users (see below).
  - `PATCH /api/usuaris/update/:id` — admin only, updates the fields in `UpdateUsuariDTO`.
- Admin status lives only in the Firebase `admin` custom claim (there is **no** `admin` column in the `Usuari` Prisma model).
  - `AdminClaimsService` (`src/services/adminClaims.service.ts`) caches the admin UIDs in memory for 5 minutes so listing users does not enumerate all Firebase users on every request. The cache lives at **module level** (not in the instance) and the module exports the shared instance `adminClaimsService`: all the services (`categoria`, `usuari`, `pagament`) use it, so there is **one** enumeration per 5 minutes and the invalidation reaches every list.
  - Because `Usuari.firebaseUid` is nullable, the database filter must be `OR: [{ firebaseUid: null }, { firebaseUid: { notIn: [...] } }]`: a plain `notIn` drops users that have never logged in with Google (SQL `NULL NOT IN (...)` is `NULL`).

## Changing the administrator role (promotion and demotion)

- `POST /api/auth/set-admin` (`adminOnly`) sets the Firebase `admin` claim of a user and **validates the final state** (`AuthService.setAdmin()`):
  - The user must **exist in the database** (`UsuariRepository.findByFirebaseUid()`): the claim lives in Firebase but the row is what the app uses. Otherwise HTTP 400 (`No s'ha trobat cap usuari amb aquest identificador de Firebase.`).
  - The validation runs **before** touching Firebase, so a rejected promotion never calls `setCustomUserClaims`.
  - After a successful change the service calls `adminClaimsService.invalidate()`: the lists filter the admins with that cache, and without the invalidation the change would not be seen until the 5 minutes expire.
- The body is `SetAdminDTO` (`{ firebaseUid, admin? }`): `admin: true` (or omitted) **promotes**, `admin: false` **demotes** (it removes the claim).
  - **Promotion** has two extra rules: the user must **not have payments** (`Un usuari amb pagaments no es pot convertir en administrador.`): an admin is never billed, so its receipts would be orphaned; and it must **not have a category** (`Un usuari amb categoria no es pot convertir en administrador.`): admins do not appear in the lists, so the category would be lost.
  - **Demotion has no restrictions**: the user simply stops being an admin and goes back to the users list as a regular member (with its receipts and its category, if it has them).
- The claim only reaches the **promoted user's** token when it is refreshed (the Firebase SDK caches the ID token for about an hour, or until the user signs in again). It is not a problem for the admin who promotes: the promoted user is somebody else.
- `tests/integration/auth.test.ts` covers the three rejections, the successful promotion and the demotion (with Firebase mocked), and checks that the cache is invalidated.

## The buttons that change the administrator role

- The button lives in the **users table** (a narrow column between the payments and the delete ones) and in the **header of the user dialog** (`UsuariDialog`).
- The rules are **duplicated in the frontend** (`getPromoteAdminBlockedReason()` in `src/lib/usuari.ts`) so the button can be disabled with an explanation, without a round trip. The backend applies the same rules (`AuthService.setAdmin()`), so the frontend never blocks a valid promotion.
- The promotion calls `POST /api/auth/set-admin` with the `firebaseUid` of the user (`SetAdminDTO`). The **response is only a message**: the promoted user is no longer in the list, so the frontend invalidates the lists instead of patching the row.
- The **confirmation lives in the page** (`UsuarisPage`), never inside the user dialog: the page owns the mutation (`useMutation`), the `ConfirmDialog` and the error message (`role="alert"` inside the dialog). The user dialog only asks the page to promote (`onRequestPromote`).
- After the promotion the page calls `invalidateUsuarisDependents()`: the promoted user disappears from the users list (the admins are filtered by their Firebase claim) and the *Usuaris* counter of the categories changes.

## Cursor pagination for users

- `GET /api/usuaris/allUsuaris/paginated` returns `PaginatedUsuarisResponseDTO` (`{ data, nextCursor, total }`).
- Query parameters: `limit` (1-100, default 20) and `cursor` (the `nextCursor` of the previous page). Invalid values return HTTP 400.
- Pagination is keyset/cursor based on `Usuari.numeroSoci` (unique), so the order is deterministic and rows are never duplicated or skipped between pages. The order is `[{ numeroSoci: 'asc' }, { id: 'asc' }]`; the users without a `numeroSoci` (the ones registered before it existed) sort last in PostgreSQL and close the pagination.
  - The cursor is validated against the filtered set; if the user was deleted or changed their number, the endpoint returns HTTP 400 and the frontend resets the list from the first page. The cursor format is checked with `/^\S{1,64}$/` (`CURSOR_REGEX` in `usuari.controller.ts`).
- The old `GET /api/usuaris/allUsuaris` endpoint still exists and keeps returning the full array.

## Shared pagination and filter kernel

- `packages/shared/src/dtos/pagination.dto.ts` defines `PaginatedResponseDTO<T>` (`{ data, nextCursor, total }`); every paginated endpoint reuses it (`PaginatedUsuarisResponseDTO`, `PaginatedQuotaConfigsResponseDTO`).
- `backend/src/utils/pagination.ts` holds the shared pieces: `DEFAULT_PAGE_SIZE` (**10**, the app standard), `MAX_PAGE_SIZE` (100), `parseLimitQuery()`, `parseCursorQuery()` and `buildPaginatedResult()` (turns `limit + 1` rows into `data`/`nextCursor`).
- `backend/src/utils/filters.ts` holds the shared validators: `assertUuid()`, `assertBoolean()`, `assertDateOnly()`, `assertNonNegativeNumber()` and `assertSeason()` (AAAA-AAAA with exactly one year of difference). It also holds `MAX_SEARCH_LENGTH` (100) and `escapeLike()`, shared by the text searches of users and quota configs.
- `backend/src/utils/zoned-date.ts` resolves day boundaries in `APP_TIME_ZONE` (`src/config/timezone.ts`, `Europe/Madrid`) and is DST-aware.
  - The UTC offset is computed from the **midday** of the requested day, not from the hour being converted: at the edge of midnight the local time of a UTC instant can already be on the next day, and the end of the day would end up a day late.
- Frontend: `src/lib/urlFilters.ts` (`mergeFilterParams`, `countActiveFilterValues`, `filterRangeValue`) and `src/components/filters/` are shared by every entity with filters.
  - The shared components of `src/components/filters/`: `CollapsibleFiltersPanel` (the collapsible panel shell), `FilterGroup` (a **titled group** of filters, with a responsive grid of 1 to 4 columns), `FilterField` (label + control + hint), `FilterCheckbox` (the checkbox with its label inside, the aligned pattern), `DateRangeGroup` (the date range fieldset) and `EstatSelector` (the main status selector, generic over the options).
  - `filterStyles.ts` holds the classes of the filter controls (`filterInputClasses`, `filterLabelClasses`, `filterHintClasses`): they are **not** duplicated per file any more.
  - The panels are **grouped**: the users (*Cerca*, *Categoria*, *Dates*), the payments (*Cerca*, *Quota i cobrament*, *Dates*), the quota configs (*Cerca*, *Temporada i preu*) and the remittances (*Cerca i cobrament*, *Creació i enviament*).
  - `PagamentsEstatSelector` and `RemesaEstatSelector` are thin wrappers over the shared `EstatSelector`.
  - A **date range counts as one filter** in the counter (`filterRangeValue()`), because the panel shows it with a single control.
- Frontend: `src/lib/quota-config-filters.ts` also holds the season helpers `sanitizeYear()` (digits only, max 4) and `isValidTemporada()` (complete season, end year = start year + 1). The year inputs are `type="text"` with `inputMode="numeric"`, not `type="number"`, so the browser does not impose its own numeric constraints while the user types.
- The `shared` package compiles as CommonJS, so it may only export **types**; runtime constants (e.g. the quota types) live in the frontend and the backend validates against the Prisma enums.

## Filters for the paginated users endpoint

- `GET /api/usuaris/allUsuaris/paginated` accepts these optional query params (all of them are combined with `AND`):
  - `categoriaId` — exact category (must be a UUID, otherwise HTTP 400).
  - `cerca` — free text, max 100 chars. Split into words; **every** word must appear in `nom`, `cognom1` or `cognom2` (words are ANDed, fields are ORed). The email is **not** searched here: it has its own filter (`email`).
    - The comparison is case-insensitive but **accent-sensitive** (`ILIKE`): "García" matches "García" but "Garcia" does not.
  - `email` — **partial** search on `emailPrincipal` (case-insensitive, the SQL wildcards are escaped). It is a text field, so the frontend **debounces it** (300 ms) like `cerca` and `numeroSoci`.
  - `metodePagamentDefecte` — `SEPA` | `EFECTIU` | `BIZUM` | `TRANSFERENCIA`: the payment method the user's receipts are created with by default.
  - `numeroSoci` — the **exact** member number (the same split as in payments): `equals` (case-insensitive) with the SQL wildcards escaped, so `1` never matches `11`.
  - `numeroSociCerca` — a **partial** search on the member number (`contains`, case-insensitive): `1` finds the `1`, the `11` and the `201`. It is **only** used by the admin's athlete picker (the `AtletaRankingDialog`), where the member number is the only thing the admin types.
  - `entrenador` — `true` returns only coaches; omitted or `false` means **no filter** (not "only non-coaches").
  - `senseCategoria` — `true` returns only the users **without a category** (`categoriaId = null`); omitted or `false` means **no filter**. It is the counterpart of the `categoriaId` filter, so the two are contradictory: the frontend clears (and disables) the category selector while the checkbox is ticked.
  - `admin` — `true` returns only the **administrators**, `false` (the default, also when it is omitted) only the users that are **not** administrators, and `all` everybody. The admin status lives only in the Firebase `admin` claim, so the service resolves it with `AdminClaimsService.getAdminUids()` (the cached UIDs) and never with a column of the database.
  - `dataInscripcioInici`/`dataInscripcioFi`, `dataBaixaInici`/`dataBaixaFi`, `dataAltaProvaInici`/`dataAltaProvaFi`, `dataNaixementInici`/`dataNaixementFi` — inclusive `YYYY-MM-DD` ranges. Both bounds are optional and independent; an empty bound is not applied. `Inici` must be `<= Fi` and `Fi` must not be in the future (violations return HTTP 400).
    - Users whose date field is `null` are excluded as soon as a filter on that field is active.
- Date boundaries are computed in **`Europe/Madrid`** (`src/config/timezone.ts`, `src/utils/zoned-date.ts`): `Inici` is 00:00:00.000 and `Fi` is 23:59:59.999 of that day, so a record stored at 23:30 UTC belongs to the next local day.
- Filter parsing and the Prisma `where` builder live in `src/services/usuariFilters.service.ts`. Adding a new filter means adding one entry to `SIMPLE_FILTERS` or `DATE_RANGE_FILTERS` (plus the DTO field and the UI control).
- The filter `where` is combined with the admin-exclusion filter using `AND` (never a spread), because the admin filter is an `OR`.
- The frontend keeps the filters in the URL (`/usuaris?categoriaId=...&cerca=...&senseCategoria=true`), so they can be shared and survive a reload. The text search is debounced (300 ms) before hitting the API, and the filters are part of the `useInfiniteQuery` key, so changing them resets the pagination to page 1 and keeps one cache entry per filter combination.
  - The panel has **three separate search fields**: **Número de soci** (the exact number, first), **Nom complet** (the name, second) and **Correu** (the email, third), in the same order as the payments filters.
- The frontend uses `useInfiniteQuery` with an `IntersectionObserver` sentinel plus a "Carrega més usuaris" button fallback. Loaded pages are kept in the cache (`staleTime` 5 min, `gcTime` 30 min, `refetchOnMount: false`, no `maxPages`) so scrolling back up never re-requests users that are already loaded.

## The checkboxes of the users filters

- The users filter panel has two checkboxes: **«Només entrenadors»** (`entrenador`) and **«Sense categoria»** (`senseCategoria`).
- Both follow the pattern of the "Vençuts" filter of the payments panel: the `<input>` is **inside** the `<label>` (`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border …`), so the text and the box are aligned and clicking the text toggles the box.
- The old markup (a `min-h-11` label next to the input, without `flex items-center`) left the text at the top of the 44 px box and the checkbox visually misaligned.

## Filters for the paginated quota configs endpoint

- `GET /api/quotaConfigs/paginated` returns `PaginatedQuotaConfigsResponseDTO` (`{ data, nextCursor, total }`). The old `GET /api/quotaConfigs` endpoint still returns the full array.
- The cursor is `QuotaConfig.nom` (unique). The order is `[{ tipus: 'asc' }, { nom: 'asc' }]`; Prisma resolves the composite order with a cursor on `nom` correctly (verified).
- Optional query params (combined with `AND`):
  - `activa` — `actives` | `inactives` | `all` (`all`/omitted = no filter). The frontend defaults to `actives`.
  - `categoriaId` — UUID of the category.
  - `nom` — free text, max 100 chars. It is a **partial, case-insensitive** match on the quota name (`contains`), so `SUB_2` finds every quota whose name contains `SUB_20`. The SQL wildcards `%` and `_` are escaped (`escapeLike`), so they are matched literally.
  - `tipus` — `LLICENCIA` | `ACTIVITAT` | `COMPETICIO` | `SOCI`.
  - `temporada` — `AAAA-AAAA`; the quota must contain that season in `temporadesAplicada`.
    The frontend **only sends it when the season is complete and valid** (both years and the end year = start year + 1, see `isValidTemporada()`). While the user is typing, the filter is omitted instead of sending a half-typed season, which the backend rejects with HTTP 400. The backend stays strict on purpose (defence in depth).
  - `preuMinim` — number `>= 0`; the quota must cost that amount or more.
- Invalid values return HTTP 400. `QuotaConfigResponseDTO` now includes `categoriaTipus` (the readable category, e.g. `SUB_20`) next to `categoria` (its id).
- The frontend keeps the filters in the URL (`/quotes-config?activa=actives&nom=SUB_20&temporada=2024-2025`) and shows the "Actives · Inactives · Totes" selector above the table.
  - The `nom` search is debounced (300 ms) before hitting the API, like the `cerca` filter of the users page: the input shows the text right away, but the query key and the request use the debounced value (`queryFilters`).
  - `actives` is the default and is therefore **not** written to the URL; `inactives` and `all` are. If `all` were omitted, the default would silently become `actives`.

## Activating and deactivating quota configs

- `PATCH /api/quotaConfigs/activate/{id}` returns `{ quotaConfig, deactivated }`: the activated quota plus the quotas that were switched off (same `tipus` and `categoriaId`). The `deactivated` entries already carry `activa: false` because they are read after the update.
- `PATCH /api/quotaConfigs/deactivate/{id}` returns the updated quota.
- The frontend toggles with a switch (`src/components/ui/ToggleSwitch.tsx`, `role="switch"` + `aria-checked`, green when active and red when off) in the "Estat" column: the switch is the only state indicator, so there is no separate icon column.
- The frontend asks for confirmation before toggling (`src/components/ui/ConfirmDialog.tsx`):
  - Activating warns that the sibling quota of the same type and category will be switched off.
  - Deactivating warns that the category will be left without an active quota of that type.
- After a successful toggle the frontend invalidates the current query key, because the active filter (`actives`/`inactives`/`all`) changes which quotas are visible.

## Ordering the seasons

- `QuotaConfigResponseDTO.temporadesAplicada` is sorted **descending** (most recent season first), by the first year of each season.

## Editing quota configs

- The edit button (a pencil icon, inline SVG) sits in a narrow column at the far left of the table, without a visible header (`<th scope="col">` with only `sr-only` text, for screen readers).
- `src/components/quotaConfigs/QuotaConfigEditDialog.tsx` opens the edit panel (native `<dialog>`, blurred backdrop, ESC to close) and allows changing:
  - The **name** → `PATCH /api/quotaConfigs/edit/{id}` with `{ nom }`.
  - The **payment sequence** → the same endpoint with `{ tipusSequenciaDefecte }` (`RCUR`, `OOFF`, `FRST` or `FNAL`): it is the `SeqTp` of the SEPA file and it decides how the receipts of the quota are grouped in the remittance. The create dialog (`QuotaConfigDialog`) also offers it.
  - The **seasons** → each one is a chip with a ✕ that calls `PATCH /api/quotaConfigs/removeTemporades/{id}`, and a form with the two years adds one with `PATCH /api/quotaConfigs/addTemporades/{id}`. The year inputs reuse `sanitizeYear()`.
- The name is unique: a duplicate returns HTTP 400 with `Ja existeix una quota amb el nom «X».` (the service translates the Prisma `P2002` error), and an unknown id returns `QuotaConfig no trobada.` (Prisma `P2025`).
- `removeTemporades` answers `{ quotaConfig, removed, notFound, message }`: seasons that were not applied are reported in `notFound` instead of failing.
- After any change the frontend invalidates the base query key, so the list is refetched. It **also invalidates `['pagaments']`** (with `refetchType: 'all'`): the payments list shows the **name of the quota**, so a renamed quota would keep showing the old name.

## Deleting quota configs

- The table has a **selection checkbox** on every row (and one in the header) and a **trash icon** (`src/components/ui/DeleteIconButton.tsx`, the same one that deletes categories) in the header, next to *Nova quota*. The button is **disabled without a selection**.
- `DELETE /api/quotaConfigs` deletes the selected quotas in one request (`{ ids: [...] }`). A quota **with payments cannot be deleted**: the service answers HTTP 409 with the number of payments that block it, and the frontend shows that message instead of deleting.
- `QuotaConfigResponseDTO.numPagaments` is the number of payments of the quota: it is what the table shows and what lets the admin know which quotas are safe to delete.
- The deletion asks for confirmation with `ConfirmDialog`, which states how many quotas are affected and warns that the operation cannot be undone.
- After the deletion the frontend invalidates the base query key (`['quotaConfigs', 'infinite', userId]`), so the list and every combination of filters are refreshed.

## Creating and editing categories

- `POST /api/categories/create` validates `tipus` against the `TCategoria` enum (case-insensitive, trimmed): an unknown value returns HTTP 400 with `El tipus «X» no és una categoria vàlida. Els tipus vàlids són: …`. A duplicated `tipus` returns 400 with `Ja existeix una categoria amb el tipus «X».` (the service translates the Prisma `P2002` error).
- `anyNaixement` is **never sent by the client**: `CategoriaService.computeAnyNaixement()` fills it for the 10 official categories (`CATEGORIES_OFICIALS`: `SUB_8` … `MASTER`) and leaves it empty for `G_A_S`, `INDIVIDUAL` and `NO_ATLETA`.
- `PATCH /api/categories/edit/{id}` only accepts `diesActivitat`, `horaEntrada`, `horaSortida` and `detalls`. **`tipus` is not editable** (it is unique and part of the identity of the category), so a mistake when creating means deleting and recreating the category.
- Runtime constants for the frontend live in `src/lib/categorias.ts` (`CATEGORIA_TIPUS`, `CATEGORIA_TIPUS_LABELS`, `CATEGORIES_OFICIALS`, `DIES_SETMANA` with the `Dl`/`Dt`/`Dm`/`Dj`/`Dv` abbreviations and `formatAnysNaixement()`). The `shared` package only exports the `CategoriaTipus` and `DiesSetmana` **types**; the backend validates against the Prisma enums.

## Assigning categories to users

- `POST /api/categories/assignCategoriesToUsers` **only touches users that can be assigned by age**:
  - `UsuariRepository.findUsersForCategoriaAssignment()` only returns users whose `categoriaId` is `null` **or** belongs to an official category. Users in a non-official category (`G_A_S`, `INDIVIDUAL`, `NO_ATLETA`) are assigned by hand and are **never touched**.
  - The category is recomputed from the birth year: if no official category matches, the user is left with `categoriaId = null` so the admin can see them and assign a category by hand.
  - Only the users whose category actually changes are written, and `updated` counts those users.
- `POST /api/categories/updateAnyNaixement` recomputes `anyNaixement` for the 10 **official** categories only (`SUB_8` → `MASTER`); the three non-official ones are not touched.
  - It compares **every** official category against `computeAnyNaixement()` and only writes the ones that differ, so it is idempotent (a second call returns `updated: false`). It used to check only the first category of the list, which made it answer "ja tenen els anys correctes" even when another category was wrong.

## Managing categories from the frontend

- `CategoriesPage` (`/categories`, admin only) has a **Nova Categoria** button in the header (same style as *Nova Quota*) and a pencil button per row.
- The pencil sits in a narrow column at the far left of the table, without a visible header (`<th scope="col">` with only `sr-only` text), and in the header of the mobile cards. It uses the shared `src/components/ui/EditIconButton.tsx` (inline SVG, 44×44 px), also used by `QuotesConfigPage`.
- `src/components/categorias/DiesActivitatSelector.tsx` is the selector of the five day "balls" (`Dl`, `Dt`, `Dm`, `Dj`, `Dv`), shared by the create and the edit dialogs:
  - Always rendered in canonical order and centered (`justify-center`).
  - Each ball is `aria-pressed`, 44×44 px, and its accessible name includes the visible abbreviation (`"Dilluns (Dl)"`, WCAG 2.5.3).
- `src/components/categorias/DiesActivitatText.tsx` is the **read-only** version used in the *Dies* column of the table and in the mobile cards: the days are shown **as text** (the abbreviations separated by commas, e.g. «Dl, Dm»), not as balls. The visible text is `aria-hidden` and an `sr-only` text carries the full day names (or `Sense dies definits`).
- The **years of birth** are shown as a **range** (`formatAnysNaixement()` in `src/lib/categorias.ts`): from the smallest year to the largest one (e.g. «2016–2018»), because enumerating them took the whole cell.
- `src/components/categorias/CategoriaDialog.tsx` (create) disables in the `tipus` select the categories that already exist, and never sends `anyNaixement`. `src/components/categorias/CategoriaEditDialog.tsx` (edit) only sends `diesActivitat`, `horaEntrada`, `horaSortida` and `detalls`; the `tipus` is shown as read-only because the backend does not allow changing it.
- Both dialogs require the two hours or none, and `horaEntrada <= horaSortida` (the backend validates it too).
- After creating or editing, the page invalidates `['categories', user?.id]`, which is the same key `QuotesConfigPage` uses for its category dropdown, so both are refreshed.
- Two maintenance buttons sit to the left of *Nova Categoria*:
  - **Actualitza els anys de naixement** → `POST /api/categories/updateAnyNaixement`, shows the `message` of the response.
  - **Assigna les categories als usuaris** → `POST /api/categories/assignCategoriesToUsers`, shows how many users changed category (`updated`).
  - Both disable themselves while running, show the error in a `QueryError`, and invalidate `['categories', user?.id]` (the *Usuaris* counter of each category changes).

## Pending payments in the users list

- `UsuariResponseDTO.pagamentsPendents` is the number of payments in `PENDENT` state. `UsuariRepository` includes `pagaments: { select: { id: true, estat: true } }` so the count needs no extra query, and both `UsuariService` and `AuthService` map it.
- `src/lib/usuari.ts` holds `USUARI_FIELD_LABELS` as `satisfies Record<keyof UsuariResponseDTO, string>`: **adding a field to the DTO requires adding its label there**, otherwise the frontend build fails.
- The fields of the user dialog are **grouped in sections** (`USUARI_DETAIL_GROUPS` in the same file): *Identificació*, *Contacte*, *Dades personals*, *Adreça*, *Documentació*, *Tutor legal*, *Club i inscripció*, *Dades bancàries*, *Pagaments* and *Registre*. Every field of the DTO is in exactly one group.
- **The technical identifiers are not shown** in the user dialog: `id`, `firebaseUid`, `usuariFamiliarId`, `categoriaId` and `pagamentIds` are not in any group, and neither is `admin` (in the users list it is always false, because the administrators are filtered out). They stay in the DTO (and in `USUARI_FIELD_LABELS`), but they are not displayed.
- **The `Usuari.imatgePerfil` field has been removed** (the column, the DTO and the label): the avatar of a user is always the **initials** (`UsuariAvatar`), and the only image of the club is the **logotip** (`ConfiguracioClub.logotip`).
  - The two readable counterparts come from the DTO: `categoriaTipus` (e.g. `SUB_20`) and `usuariFamiliarNom` (the full name of the family member). Both are mapped by `UsuariService` and `AuthService`, and the repository includes them (`categoria: { select: { tipus: true } }` and `usuariFamiliar: { select: { nom, cognom1, cognom2, numeroSoci } }`).
  - `buildUsuariNom()` (`src/utils/nom-usuari.ts`) builds the full name of a user (the parts that are not empty are joined with a space) and returns `null` when there is no name at all.
  - `UsuarisPage.getCategoryName()` uses `categoriaTipus` and only falls back to the map of categories if the type is missing.
- Both dialogs (the user and the payment) render their fields with the **shared component** `src/components/ui/DetallGroups.tsx`: each group is a section with its title (`DetallSectionTitle`) and its fields are rows (`grid gap-1 px-5 py-3 sm:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]`) inside a `<dl className="divide-y divide-muted">`.

## The users table

- Above the filters panel there is the **admin selector** (`UsuarisAdminSelector`, a thin wrapper over the shared `EstatSelector`): *No administradors* (the default, the same list as before), *Administradors* and *Tots*. It is written to the URL as `admin=true|false|all` (the default is not written).
- The **trainer** flag is **not** a column of the table: it is edited only from the user dialog. `UsuariEditForm` has it as its **first field**, a `checkbox` ("Entrenador") with the `RunnerIcon` (`src/components/icons.tsx`) next to the label, using the same aligned pattern as the "Vençuts" filter (`flex min-h-11 items-center gap-3`).
  - The form sends `entrenador` in the `PATCH /api/usuaris/update/{id}` body (`UpdateUsuariDTO.entrenador`), so ticking it makes the user a trainer and unticking it removes the flag (there is no `null`).
  - The `ToggleSwitch` component keeps only its original look (green/red with the white knob), used by the quota configs.
- The **selection checkboxes** are the first column of the table, to the **left of the pencil**: one per row (desktop table and mobile card) and one in the header. They use the same kernel as `PagamentsPage`:
  - The header checkbox selects **all the users matching the current filter**, even the ones that are not loaded (two modes: explicit ids and "all matching"; the counter shows `total` in the latter).
  - Unchecking a row while in "all matching" mode switches back to the explicit mode with the loaded rows.
  - Changing the filters (including the search text) clears the selection.
  - The counter "N usuaris seleccionats" is shown under the page title with `role="status"`.
- The **edit** button is the shared pencil `src/components/ui/EditIconButton.tsx`, in a narrow column right after the checkboxes (with a `<th scope="col">` that only has `sr-only` text), exactly as in `CategoriesPage` and `QuotesConfigPage`. The mobile card shows the same pencil on the right of the user data.
- The name, the avatar and the category are a single button (the whole row opens the user details dialog); the pencil opens the same dialog in edit mode.
- The secondary line of each row (desktop and mobile card) is **`numeroSoci` · `Categoria`** (`getSecondaryLine()` in `UsuarisPage`), so the club member number is always visible in the list.
- At the **far right** of the row there are two shared icon buttons: the receipt (`src/components/ui/PaymentsIconButton.tsx`), which opens the user's payments dialog, and the chevron (`src/components/ui/PaymentsPageIconButton.tsx`), which goes to `/pagaments?numeroSoci=<numeroSoci>`.
- The **promote to administrator** button is a shield with a check (`ShieldCheckIcon` in `src/components/icons.tsx`, the button in `src/components/ui/PromoteAdminIconButton.tsx` and the domain wrapper in `src/components/usuaris/PromoteAdminButton.tsx`). It sits in a narrow column **between the payments and the delete** ones, and it is also in the **header of the user dialog** (`UsuariDialog`), next to the close button.
- The **demote** button is the same column with a shield with a cross (`ShieldXIcon`, `src/components/ui/DemoteAdminIconButton.tsx` and `src/components/usuaris/DemoteAdminButton.tsx`): it is shown **instead of** the promotion button when the user is an admin (`usuari.admin`). It is disabled (with the reason in the `title`) when the user has no Firebase account (there is no claim to remove).
  - It is **disabled** (with the reason in the `title`) when the user cannot be promoted: `getPromoteAdminBlockedReason()` in `src/lib/usuari.ts` replicates the backend rules (no Firebase account, has payments, has a category).
  - The **confirmation dialog is in the page** (`UsuarisPage`), not nested inside the user dialog: the page owns the mutation, the `ConfirmDialog` and the error message. Two sibling modal dialogs are the safe pattern (a `<dialog>` inside another `<dialog>` depends on the inertness rules of the top layer).
  - On success the page closes the user dialog, shows the message and calls `invalidateUsuarisDependents()`: a promoted user **disappears from the lists** (the admins are not shown) and the category counters change.
- The **delete** button is the shared `src/components/ui/DeleteIconButton.tsx` (red inline SVG) in a narrow column at the **very end** of the table, with a `<th scope="col">` that only has `sr-only` text. The mobile card shows it next to the trainer switch.
  - `ConfirmDialog` asks for confirmation and warns that the operation cannot be undone: the user's payments are deleted (`Pagament.usuariId` is `ON DELETE CASCADE`), the users who had them as a family member lose the link (`ON DELETE SET NULL`) and their Google account is deleted if they had logged in.
  - `DELETE /api/usuaris/{id}` (admin only) also deletes the Firebase user, so the row disappears optimistically and the list is invalidated afterwards.
- The page has **no** "Torna a l'inici" link any more.

## Assigning a family member

- The **Assigna familiar** button sits in the page header, to the **left** of *+ Registrar*. It is **disabled when there is no selection**, and also in the "all matching" mode (that mode has no ids, and the request body needs them): in that case an amber notice explains that the users have to be selected explicitly.
- `src/components/usuaris/UsuariFamiliarDialog.tsx` (native `<dialog>`) asks for the **numeroSoci** of the family member and resolves it **in the frontend**: `GET /api/usuaris/allUsuaris/paginated?cerca=<numeroSoci>&limit=100` (the search is partial, so the exact `numeroSoci` is picked from the results). No new endpoint is needed.
  - If no user matches the number exactly, the dialog shows `No s'ha trobat cap usuari amb el número de soci «X».`.
  - The family member cannot be one of the selected users (the dialog disables the button and the backend also rejects it).
- The request is `PATCH /api/usuaris/setFamiliar/{idDelFamiliar}` with `{ usuariIds: [...ids seleccionados] }`: the family member is assigned to **all** the selected users in one transaction (the backend validates that the users exist, that nobody is their own family member and that there are no circular relations).
- After the assignment the dialog closes, the selection is cleared, the users list is invalidated and a `role="status"` message shows how many users were assigned.

## Assigning and removing the category of the selected users

- The users page has two more header buttons, to the **left** of *Assigna familiar*: **«Assigna categoria»** and **«Sense categoria»**. Both are **disabled when there is no selection** and also in the "all matching" mode (that mode has no ids, and the request body needs them): the amber notice explains that the users have to be selected explicitly.
- **«Assigna categoria»** always opens `src/components/usuaris/UsuariCategoriaDialog.tsx` (native `<dialog>`, blurred backdrop, ESC to close): a `<select>` with the categories of the club → `PATCH /api/categories/set/{categoriaId}` with `{ usuariIds: [...] }`.
- **«Sense categoria»** applies the change **directly** when all the selected users share the **same** category (`PATCH /api/categories/unset/{categoriaId}`); if they have **more than one** category, the same dialog is opened in "unset" mode and the admin **picks which category is removed** (the users of the other categories are not touched, because the backend's `unsetUsers` only affects the users whose `categoriaId` matches).
  - If the selected users have no category at all, the action only shows the message `Els usuaris seleccionats ja estan sense categoria.`
- The dialog already exists in the backend: `PATCH /api/categories/set/:id` and `PATCH /api/categories/unset/:id` (admin only, body `SetCategoriaDTO { usuariIds }`), both validated by `CategoriaService.updateUsers()` (the category must exist and all the users must exist).
- After the change the frontend invalidates the users' dependents (`invalidateUsuarisDependents()`), because the category of the users and the *Usuaris* counter of the categories change.

## Validating the update of a user

`PATCH /api/usuaris/update/{id}` validates the **final state** of the user (the sent values plus the current ones) in `UsuariService.validateUpdateUsuari()`:
- The **tutor package** (`nomTutor`, `emailTutor`, `tipusDocumentTutor`, `numeroDocumentTutor`) travels together: if one of them is filled, all of them have to be (`nomTutor, emailTutor, tipusDocumentTutor i numeroDocumentTutor han d'anar junts.`).
- The **IBAN cannot be emptied** (`L'IBAN no es pot deixar buit.`): sending `iban: ''` or `iban: null` is rejected. The **admin is the only exception** (it has no IBAN): it is detected with `AdminClaimsService.getAdminUids()` (`UsuariService.isAdminUser()`).
- A **minor** (`isMinor()`, 18 years, `Europe/Madrid`) must always have the complete tutor data (`Un usuari menor d'edat necessita les dades del tutor legal.`) and an IBAN (`Un usuari menor d'edat necessita un IBAN.`). When the birth date changes and the user becomes an adult, the tutor data can be removed.
- The frontend applies the same rules in `UsuariEditForm.validateForm()` (the IBAN cannot be empty and the tutor fields go together), so the error appears without a round trip.

## The legal tutor's data

- `Usuari.emailTutor` (`String?`) is the **legal guardian's email**, next to `nomTutor` in the Prisma model. It is part of the **tutor package**: `nomTutor`, `emailTutor`, `tipusDocumentTutor` and `numeroDocumentTutor` always travel together (the backend rejects the update with `nomTutor, emailTutor, tipusDocumentTutor i numeroDocumentTutor han d'anar junts.` if only some of them are filled).
- It is **mandatory when the user is under 18**: the registration (`POST /api/usuaris/register`) refuses a minor without it (`Un usuari menor d'edat necessita el correu electrònic del tutor legal.`).
- It is editable from the user dialog (`UsuariEditForm`, field `emailTutor`) and it is shown in the user details (`USUARI_FIELD_LABELS`).

## Registering a user from the frontend

- The **+ Registrar** button sits at the right of the page header (same style as *Nova Categoria*) and opens `src/components/usuaris/UsuariRegisterDialog.tsx` (native `<dialog>`, blurred backdrop, ESC to close).
- The form asks for the registration data plus the **IBAN**: `numeroSoci`, `emailPrincipal`, `nom`, `cognom1`, `cognom2`, `dataNaixement` and `iban`.
  - The **numeroSoci** is checked against the existing users when the field loses focus (`GET /api/usuaris/allUsuaris/paginated?cerca=…` plus an exact comparison) and an inline warning appears if it already exists; the backend rejects it anyway.
- **Above the IBAN** there is a checkbox, *«El titular del compte és el tutor legal»*, that is **ticked by default** for an adult and **hidden** for a minor (a minor always uses the tutor's account). Ticking it for an adult opens the **tutor dialog** (`UsuariTutorDialog` with `motiu='titular'`), where the tutor's name, email, document type, document number and IBAN are asked; unticking it registers the adult with their own account and the tutor is only stored as the legal guardian.
  - The backend accepts the tutor of an adult (`POST /api/usuaris/register`): the tutor's data is saved on the user and the IBAN of the tutor becomes the one of the account. The holder's DNI/NIE is the **adult's** one and the tutor's document is only the legal guardian's.
- If the birth date means the user is **under 18** (`isMinor()` in `src/lib/date.ts`, 18 years, `Europe/Madrid`), the IBAN field is replaced by a note and pressing *Registra* opens the **second dialog** `src/components/usuaris/UsuariTutorDialog.tsx` with `motiu='menor'` (name, **email**, document type, document number and **IBAN of the tutor**, all mandatory). Only then is the user registered, with the tutor's data and IBAN.
- The registration is a single `POST /api/usuaris/register` call (the backend does everything in one transaction). On success the dialog closes, a `role="status"` message shows the new user and the users list is invalidated.
- **After registering, the edit dialog of the new user opens** (`UsuariDialog` with `initialMode: 'edit'`): the admin completes the data that the registration form does not ask for (address, documents, club dates). The dialog shows a blue notice (*«Usuari registrat correctament. Ara pots completar les dades que falten.»*) that disappears when the dialog is closed or the data is saved.
  - The register dialog and the user dialog are **sibling** modals: the first is unmounted in the same commit in which the second is mounted, so they never overlap in the top layer.
- **The new user has to end up visible in `/usuaris`**: the list is paginated by `numeroSoci` (ascending), so a new member number can be on a later page. The page keeps the registered user pending and, **every time the filters change**, it calls `loadUntilFound()` (the generic helper of the pagination hook): the list goes back to the **first page** and the following pages are loaded until the new user appears, so it is shown right away whenever the active filters match it.
  - Before loading anything, the page asks the backend whether the user matches the active filters (one request: the same filters plus the **exact** `numeroSoci` of the new user). If it does not match, nothing is loaded and the amber notice appears with the button **«Mostra només aquest usuari»**, which replaces the active filters with the `numeroSoci` filter of the new user (the exact filter of the backend, so it always returns exactly that user). The notice disappears when the user appears in the list or when it is dismissed.
  - The notice is not shown while the list is being reloaded (`isCarregantRegistrat`), so it never flashes.

## Payments of a single user

- `src/components/usuaris/UsuariPagamentsDialog.tsx` is the dialog with the payments of one user. It follows the structure of `CategoriaAtletesDialog` (native `<dialog>`, `showModal()`, ESC and click outside to close).
  - The header shows the **user's name** and, below it, the user's **category**; the user filter is applied silently through the `usuariId` filter of `/api/pagaments/paginated` (it is not shown in the filter panel).
  - The filters are **local state** of the dialog (they are not written to the URL): the status selector (`PagamentsEstatSelector`, shared with `PagamentsPage`) plus the collapsible panel with quota type, overdue, minimum/maximum price and the two date ranges. The two text searches (the member number and the name) and the category filter are hidden (`showCerca` / `showCategoria` of `PagamentsFilters`).
  - Each row shows the payment details (`PagamentDetails` with `showUsuari={false}`, so the email and the name are not repeated), the status icon and the row actions (`PagamentRowActions`, only for pending payments). There are **no selection checkboxes** and **no** "Crea pagaments" button.
  - The dialog reuses the **shared hook** `src/components/pagaments/usePagamentsList.ts` and the **shared pagination** `src/components/pagaments/PagamentsPagination.tsx` (same page size, stale time and gc time as `PagamentsPage`).
  - In the header, at the right of the user's name, there is a **chevron button** that closes the dialog and goes to `/pagaments?numeroSoci=<numeroSoci>` (the number shows up in the page's search box, like the athletes dialog does).
- The receipt icon button is shared: `src/components/ui/PaymentsIconButton.tsx` is used by `CategoriaAtletesDialog`, by `UsuarisPage` and by the users table.
- The chevron button is shared too: `src/components/ui/PaymentsPageIconButton.tsx` (it reuses the `ChevronRightIcon` of `src/components/icons.tsx`). It is used in the dialog header and in every row of the users table, **to the right of the receipt icon**.

## Generating payments by categories

- `POST /api/pagaments/byCategories/{type}` creates a payment **only for the non-admin users** of the indicated categories.
  - `PagamentRepository.findCategoriesWithUsersAndConfigs()` selects `usuaris: { id, firebaseUid, metodePagamentDefecte }` and `PagamentService` discards the users whose `firebaseUid` is in `AdminClaimsService.getAdminUids()` (cached 5 min), because the admin status lives only in the Firebase `admin` claim.
  - A user without `firebaseUid` has never logged in, so it cannot be an admin and **is** billed.
  - When every user of the categories is an admin, the endpoint answers HTTP 400 with `No hi ha usuaris no administradors associats a les categories indicades.`
  - The body requires `periodeFacturacio` (`{ categoriaIds, periodeFacturacio }`): it identifies the billing period and the unique index `(usuariId, quotaConfigId, periodeFacturacio, numeroIntent)` is what prevents billing the same period twice.
- The **concepte** of a generated payment is automatic and read-only: `Quota «Llicència» · SUB_23 · 2026-12` (the quota type in Catalan, the category and the billing period). It is the text the member sees on the bank statement.
  - `PagamentService.formatConcepte()` builds it with `QUOTA_TIPUS_LABELS` (`apps/mac-pwa-backend/src/config/quota-tipos.ts`), a backend copy of the labels that the frontend has in `src/lib/quota-config-filters.ts` (the `shared` package only exports types).
  - The `metodePagament` comes from the user (`Usuari.metodePagamentDefecte`) and the `tipusSequencia` from the quota (`QuotaConfig.tipusSequenciaDefecte`).
  - `MePagamentResponseDTO` therefore exposes `createdAt`, so the user's own list can show when the payment was created (column *Creat* of the "Els meus pagaments" table).
  - Payments created before this change keep the old motive (`Pagament de la quota '…', categoria '…', generada el dia '…'`): the frontend is the one that cleans them up for display.

## Previewing the generation of payments

- `POST /api/pagaments/preview/{type}` (admin only) **does not create anything**: it returns a `PagamentsPreviewResponseDTO` with:
  - `combinacionsFaltants` — every type × category combination that has **no active `QuotaConfig`** (`{ categoriaId, categoriaTipus, tipus }`).
  - `resum` — one entry per category that does have an active quota (`{ categoriaId, categoriaTipus, quotaConfigId, quotaConfigNom, preuBase, numUsuaris }`), where `numUsuaris` counts only the **non-admin** users.
- The route is declared **before** `POST /byCategories/:type`, and the type travels in the path, like the creation endpoint.
- `PagamentService.prepareCategories()` is the shared kernel: it validates the categories, keeps only the **active** quota config of the requested type and discards the admin users (`AdminClaimsService`).
- `POST /api/pagaments/byCategories/{type}` **no longer fails on the first missing combination**: it collects them all and answers HTTP 400 with the readable message plus a `combinacionsFaltants` array, so the client can show every missing combination at once. **No payment is created** in that case.
- The check only looks at `QuotaConfig.activa` (the season `temporadesAplicada` is not taken into account), and a category may have several quotas of the same type: the first **active** one is used.

## Guard against deleting the whole table

- `DELETE /api/pagaments` with `{ filtres: {...} }` requires **at least one active filter**: without them the request is rejected with HTTP 400 (`Cal filtrar la llista per poder eliminar els pagaments.`), so the "select all matching" mode can no longer wipe the table in one click. An explicit list of `ids` is still accepted without filters.

## Creating payments from the frontend

- `src/components/pagaments/PagamentCreateDialog.tsx` opens the creation form (native `<dialog>`, blurred backdrop, ESC to close) from the "Crea pagaments" button in the page header.
  - The **type** is a `<select>` with `QUOTA_TIPUS` / `QUOTA_TIPUS_LABELS` (`src/lib/quota-config-filters.ts`).
  - The **categories** are a list of checkboxes (one per category, with its number of non-admin users); the "Totes" and "Cap" buttons select or clear the whole list.
  - The dialog is **read-only for the payment data**: the price, the due date and the motive are computed by the backend from the active quota config. Only the type and the categories are chosen.
- The dialog calls `POST /api/pagaments/preview/{type}` with a `useQuery` whose key is `['pagaments', 'preview', tipus, categoriaIds]` (the ids are sorted, so the key does not change with the selection order) and `enabled` only when at least one category is selected.
  - The **missing combinations** are shown in a red box and **the "Crea els pagaments" button stays disabled** while there is at least one.
  - The **summary** shows, per category, the quota config, its price and the number of users to bill, plus the total number of payments to be created.
- After creating, the page closes the dialog, shows `S’han creat N pagaments.` and invalidates the **base** query key (`['pagaments', 'infinite', userId]`).

## Paginated list of payments

- `GET /api/pagaments/paginated` (admin only) returns `PaginatedPagamentsResponseDTO` (`{ data, nextCursor, total }`) with `PagamentListResponseDTO` rows (user number, email and name, quota name and type, category, price, dates and status).
  - `PagamentListResponseDTO.usuariNumeroSoci` is the club member number of the user of the payment (`null` for legacy users). The list shows it **instead of** the email (`PagamentDetails`), falling back to the email when there is no number.
- The route is declared **before** `GET /:ususariId`, otherwise Express would match `/paginated` as a user id.
- Query parameters (all combined with `AND`):
  - `cerca` — free text, max 100 chars, over the user's name and surnames (every word must match, accent-sensitive `ILIKE`). It does **not** search the member number any more: that has its own filter.
  - `numeroSoci` — the **exact** member number of the user of the payment. It is compared with `equals` (case-insensitive) and the SQL wildcards are escaped, so `1` never matches `11`. The frontend sends it as a separate field, so a member number is never confused with a name.
  - `referencia` — the `EndToEndId` of the receipt (the reference the bank returns when a receipt is returned), a **partial** match.
  - `categoriaId` — the category of the payment's **QuotaConfig** (not the user's category): the payment stays linked to the category that was billed.
  - `remesaNom` — the **name** of the remittance the receipt belongs to, a **partial** match that is **insensitive to accents and case** (see "The accent-insensitive search" below). It is resolved in the service (the ids of the matching remittances), because the SQL comparison of `Remesa.nom` is accent-sensitive. The receipts of **every** remittance whose name matches are returned (the filter is a union, not an intersection).
  - `tipus` — `LLICENCIA` | `ACTIVITAT` | `COMPETICIO` | `SOCI`.
  - `estat` — `PENDENT` | `EN_REMESA` | `PAGAT` | `RETORNAT` | `ANULLAT` (omitted = no filter).
  - `preuMinim` / `preuMaxim` — both `>= 0`; `preuMinim > preuMaxim` is rejected.
  - `dataCreacioInici` / `dataCreacioFi` — range over `createdAt` (when the payment was generated).
  - `dataPagamentInici` / `dataPagamentFi` — range over `dataPagament` (only paid payments have it).
  - `dataLimitInici` / `dataLimitFi` — range over `dataLimit` (the due date).
  - `vencuts` — `true` | `false` (omitted = no filter): only the payments whose due date (`dataLimit`) is **before the start of today** in `Europe/Madrid`. A payment that falls due today is not overdue yet. The value is validated with `assertBoolean()`, so anything other than `true`/`false` is rejected with HTTP 400.
  - `usuariId` — UUID of the user of the payment (**exact** match, not a text search): only that user's payments. It is validated with `assertUuid()`, so an invalid id answers HTTP 400 (`L'identificador de usuari no és vàlid.`). It is used by the user's payments dialog.
  - Date bounds are inclusive and resolved in `Europe/Madrid` (`src/utils/zoned-date.ts`); the end bound cannot be in the future.
- The cursor is **composite**: `createdAt` + `id`, encoded in base64url (`encodePagamentCursor` / `decodePagamentCursor` in `pagament.repository.ts`). `createdAt` is not unique, so the id breaks the tie and no row is repeated or skipped. The order is `createdAt desc, id desc`.
- An invalid or out-of-filter cursor answers HTTP 400 (`InvalidCursorError`), so the client restarts the list from the first page.
- The filter parsing and the Prisma `where` builder live in `src/services/pagamentFilters.service.ts` (same shape as `usuariFilters.service.ts`).

## The three text searches of the payments

The payments list has **three separate text searches**, because they look for very different things and mixing them gives wrong results:

- **`cerca`** — the **name** of the member (first name and surnames). Every word has to appear in one of them; the comparison is case-insensitive but **accent-sensitive** (`ILIKE`).
- **`numeroSoci`** — the **exact** member number. It is compared with `equals` (case-insensitive), not with `contains`: the member number is an identifier, so `1` must not match `11`. The SQL wildcards are escaped (`escapeLike`), so a number with `%` or `_` is matched literally.
- **`referencia`** — the `EndToEndId` of the receipt (`PAG` + the UUID without dashes), a **partial** match. The bank returns this reference when a receipt is returned, so it is the fastest way to find the returned ones.

They are **three different query parameters** and **three different fields** in the frontend. The member number is never sent in `cerca` (it used to be, and that is why the two were split): a search of "1" has to find the member `1` and not everybody whose name contains a "1".

The same three searches are available in the reconciliation dialog of a remittance, where they filter **all** the pages of the remittance (the search is done on the server).

## The accent-insensitive search

The searches by **remittance name** (`remesaNom` in the payments and `cerca` in the remittances) are **insensitive to accents and case**: "Llicencia" finds "Llicència", and "llicencia" finds it too.

- The comparison is done in **JavaScript**, not in SQL: `normalitzarText()` (`src/utils/text.ts`) removes the accents, lowercases and collapses the spaces. PostgreSQL's `ILIKE` is accent-sensitive, so the SQL comparison cannot do it.
- The service resolves the **ids** of the matching remittances (`src/services/remesaSearch.service.ts`: `idsAmbNom()` and `idsAmbCerca()`) and the `where` builder filters the receipts by `remesaId: { in: [...] }`.
- The remittance list uses `RemesaRepository.findAllPerfil()`: it loads the remittances of the club and filters them in memory, because the list is short and the name is the only free-text field.
- The **name of the user** keeps the accent-sensitive `ILIKE`: it is a different thing and its behaviour has not changed.

## Payments page for admins

- `PagamentsPage` (`/pagaments`) shows the **global** paginated list to admins and the **member's own** paginated list to the rest of the users (the admin-only banner "El llistat global de pagaments encara no està disponible" is gone).
- The **main filter is the status selector** (`Tots` · `Pendent` · `En remesa` · `Pagat` · `Retornat` · `Anul·lat`), rendered above the filters panel as a group of buttons with `aria-pressed`. The default is `Tots`, which is **not** written to the URL (omitting it means `Tots`). The selector is the shared component `src/components/pagaments/PagamentsEstatSelector.tsx` (also used by the user's payments dialog).
- The status selector shares its row with the **bulk actions on the selection** (*Marca com a pagats* · *Marca com a cancel·lats*), which sit on the right of the same row (the height of the filters). The **header** holds the *Crea pagaments* button and, to its right, the **trash icon** that deletes the selection.
- The rest of the filters live in `src/components/pagaments/PagamentsFilters.tsx` (collapsible panel): the **three text searches** (*Nom complet*, *Número de soci* and *Referència SEPA*), the **remittance name** (*Nom de la remesa*), category (the category of the payment's `QuotaConfig`), quota type, the **Vençuts** checkbox, minimum and maximum price, and two date ranges (creation and payment date).
  - The three searches are **three separate fields** and their order is always the same in the users and the payments filters: **Número de soci** (the exact member number) first, then **Nom complet** (the name), then **Referència SEPA** (the `EndToEndId`). The member number is never sent in the name search.
  - The **remittance filter is a free text** (`remesaNom`), not a select: the list of remittances can be long and the admin knows the name, not the id. The `remesaId` filter still exists (it is what the remittance dialogs use), but it is **not** counted as an active filter: it is programmatic, not a control on the screen.
- The **Vençuts** checkbox sits **to the left of the price fields** (that row is a 3-column grid on `md`). It is kept in the URL as `vencuts=true` (never written when it is off) and it is also part of `toPagamentsFiltersDto()`, so the bulk actions resolved on the server respect it too.
- `src/lib/pagaments-filters.ts` holds the filter state, the URL round-trip (`parsePagamentsFilters` / `mergePagamentsFilters`), the API query (`buildPagamentsApiQuery`) and the active-filter counter. **Every** filter is written to the URL (`FILTER_PARAM_KEYS`) except `usuariId`, which only the user's payments dialog sets. The `periodeFacturacio` is only **sent to the API** when it has the `AAAA-MM` format, so that a half-typed period does not cause a HTTP 400. The runtime constants (`ESTAT_SELECTOR_OPTIONS`) live in the frontend because the `shared` package only exports types.
- The free-text search is debounced (300 ms) like in `UsuarisPage`, so the input shows the text right away but the request uses the debounced value.
- The list is loaded with the shared hook `src/components/pagaments/usePagamentsList.ts` (a `useInfiniteQuery` on `/pagaments/paginated` plus the `IntersectionObserver` sentinel and the "Carrega més pagaments" button of `src/components/pagaments/PagamentsPagination.tsx`); `staleTime` 5 min, `gcTime` 30 min, `refetchOnMount: false`. The **same hook** is used by the user's payments dialog and by the two dialogs of a remittance, so there is only one implementation of the pagination.
- `src/components/filters/DateRangeGroup.tsx` is the shared date-range fieldset (used by the users, payments and remittances filters) and `src/lib/date.ts` holds `todayInAppTimeZone()`.

## The member's own payments

- `GET /api/pagaments/me/paginated` (authenticated, **not** admin only) returns the **member's own** receipts, paginated and filtered: `PaginatedMePagamentsResponseDTO` (`{ data, nextCursor, total }` with `MePagamentResponseDTO` rows).
  - The condition of the user is **always** added to the filters (`PagamentService.buildWhere(filters, { usuari: { firebaseUid } })`): a member can only ever see their own receipts, whatever the filters say.
  - It reuses the **same filter parser** as the admin list (`parsePagamentFilters`), so the status, the quota type, the payment method, the billing period, the price range, the overdue flag and the date ranges work exactly the same.
  - The old `GET /api/pagaments/me` (the whole list, without pagination) still exists, but the app no longer uses it.
- `MePagamentResponseDTO` has the `id` of the receipt (the rows need a stable key) and no admin data: the member does not need the quota config, the remittance or the other users' data.
- The page (`MyPagaments` in `src/pages/PagamentsPage.tsx`) uses the **same hook** as the admin list (`usePagamentsList` with the `endpoint` option, the `scope` `'me'` and the generic `MePagamentResponseDTO`), the same status selector, the same filters panel and the same pagination component: there is only one implementation of the list.
  - The filters panel hides the ones that make no sense for a member (`showCerca={false}`, `showCategoria={false}` and `showRemesaNom={false}`): the free text searches, the category and the remittance name are admin concepts.
  - The list **refetches when the page is opened again** (`staleTime` 30 s and `refetchOnMount: true`, unlike the admin list): the receipt can have been paid by the administrator at any moment and the member has to see its real state.
  - The columns are *Concepte*, *Període*, *Venciment*, *Pagat el*, *Import* and *Estat* (the creation date gives way to the payment date, which is what the member is looking for).

## The detail of a payment

- `GET /api/pagaments/detall/{id}` (admin only) returns `PagamentDetallDTO`: **all** the information of a receipt, so the admin can decide what to do with it (mark it paid, cancel it, retry it or leave it pending).
  - The route is declared **before** `GET /api/pagaments/:ususariId` (the order of the routes matters: a two-segment path before a one-segment one).
  - The DTO has the data of the receipt (amount, state, method, period, attempt, SEPA sequence, dates, SEPA reference, return reason), the data of the **user** (number, name, email, default method and the **bank data**: IBAN, holder and DNI/NIE), the quota (name, type, base price, category) and the **remittance** (name, `MsgId` and state).
  - The `reintents` array lists the receipts that were created as a retry of this one (the retry chain), with their state, amount, due date and SEPA reference.
  - The repository has its own include for the detail (`pagamentDetallInclude`): the list query stays lean.
- `PagamentDetallDialog` (`src/components/pagaments/PagamentDetallDialog.tsx`) shows the detail in a native `<dialog>` with **the same structure as the user dialog** (`UsuariDialog`): header with the identity of the receipt, body with the list of fields and footer with the main action.
  - The fields are rendered by `PagamentDetallFields` **grouped in sections** (`PAGAMENT_DETALL_GROUPS` in `src/lib/pagaments.ts`): *Pagament*, *Usuari*, *Quota*, *Categoria* and *Remesa SEPA*, plus the *Reintents* at the end. Each section has its title above the fields.
  - The **identifiers are not shown** (the id of the receipt, of the user, of the quota, of the category, of the remittance and of the original receipt): they are not useful for the administrator. The `MsgId` of the remittance and the SEPA reference (`EndToEndId`) **are** shown, because they are the references the bank uses.
  - The labels live in `PAGAMENT_DETALL_LABELS` (`src/lib/pagaments.ts`) and follow the same pattern as `USUARI_FIELD_LABELS`: the keys are the fields that are shown, so no shown field can be left unlabelled.
  - The footer has the **"Edita el pagament"** button, which opens the existing `PagamentEditDialog` (only for `PENDENT` receipts: the backend does not allow editing the others). `PagamentEditDialog` takes a structural subset of the payment (`PagamentEditable`), so it works with both the list and the detail.
- The row of the payments table (and of the user's payments dialog) opens the detail: the data of the row is a **button** (`PagamentDetailsButton`) with an accessible name.
- The detail is loaded with `useQuery` and the key `['pagaments', 'detall', id]`: the prefix `['pagaments']` is invalidated by `invalidateUsuarisDependents()` and `invalidateRemesesDependents()`, so the dialog refreshes itself after a change.

## Payment rows and row actions

- The data of a payment is rendered by `src/components/pagaments/PagamentDetails.tsx`, **shared by the desktop row and the mobile card** so both look exactly the same. It shows, in this order:
  - The **member number** (bold, with the email as a fallback for the legacy users without one) and, when it exists, the **full name** of the user.
  - A row of **chips**: the **price** (highlighted), the **billing period** (`Període`) and the **due date** (`Venciment`).
  - The **`concepte`**, cleaned up (see below), below the chips.
  - The row only shows what the administrator looks at first. The rest (the `QuotaConfig` name, the payment date, the remittance…) is in the **detail dialog** (`PAGAMENT_DETALL_GROUPS`), which the row opens.
- The status is shown with an **icon**, not with a text badge: `src/components/pagaments/PagamentStatusIcon.tsx` renders a green check (`PAGAT`), an amber clock (`PENDENT`), a blue document (`EN_REMESA`), an orange return arrow (`RETORNAT`) or a red cross (`ANULLAT`). The icon is inline SVG inside a `<span role="img">` with `aria-label` and `title` (so the state is still announced and visible on hover), and the column is centred.
- The status cell and the row actions cell are **vertically centred** (`align-middle`): the row keeps `align-top` so the payment details stay at the top, but the status and the action buttons are aligned with the middle of the row.
- `formatPagamentConcepte(concepte, createdAt)` (`src/lib/pagaments.ts`) cleans the concept **for display only** (the data in the database is not modified):
  - The old motive (`Pagament de la quota 'LLICENCIA', categoria 'SUB_23', generada el dia '10/12/2026'`) is converted to the current format (`Quota «Llicència» · SUB_23`).
  - Any motive loses its trailing date (`…, generat el 11/12/2026` or `…, generada el dia '…'`), and the date is added back **always from `createdAt`**, so every row shows the same format and the same day (the one of the *Creat* column).
  - It is also used in the user's own list ("Els meus pagaments"), whose *Concepte* column is the concept.
- `src/components/pagaments/PagamentRowActions.tsx` renders the icon buttons of a row: check = pay, cross = cancel and pencil = edit. The first three **only appear when the payment is `PENDENT`**, because the backend only allows changing a pending payment; when it is `PAGAT` only the return arrow appears (the bank returned it).
- The **retry button** (`src/components/pagaments/PagamentRetryButton.tsx`) sits in its own **column without a visible header** at the far right of the payments table (the header only has `sr-only` text). It only appears when the payment is `RETORNAT`, because that is the only state the backend can retry, and it is disabled (with an explanatory `title`) when the payment already has a live retry. The retry keeps the payment method of the original receipt. The icons are inline SVG (44×44 px) with a descriptive `aria-label`.
- The row actions call `PATCH /pagaments/paid` or `PATCH /pagaments/canceled` with a single id, show the result in a `role="status"` notice and invalidate the **base** query key (`['pagaments', 'infinite', user?.id]`), so every filter combination is refreshed.
- `PagamentEditDialog` (`src/components/pagaments/PagamentEditDialog.tsx`) edits the **amount** and the **payment method** of a `PENDENT` receipt (`PATCH /api/pagaments/{id}`): it is opened by the pencil of the row and also works from the payments dialog of a user.
- `PagamentRetornatDialog` (`src/components/pagaments/PagamentRetornatDialog.tsx`) marks a `PAGAT` receipt as returned by the bank (`PATCH /api/pagaments/{id}/marcar-retornat`) and asks for the reason (optional).
- The remittance's detail dialog has a button that opens the payments filtered by that remittance (`/pagaments?remesaNom=<nom>`). The **name of the remittance** is no longer shown in the row (it is in the detail dialog of the payment), but the row still shows the **billing period**.
- Payments paid **before** the `dataPagament` change keep `dataPagament` empty: the field only records the date from the moment the payment is marked as paid.

## Selecting payments and bulk actions

- Every row (and the mobile card) has a **checkbox on the far left**, and the table header has a checkbox that selects **all the payments matching the current filter, even the ones that are not loaded**.
- The selection checkboxes are **centred** (`align-middle text-center` in the table, `items-center` in the mobile card): the rows keep `align-top` so the payment details stay at the top, but the checkbox is aligned with the middle of the row and in the middle of its column.
- The selection has two modes:
  - **Explicit**: the ids of the checked rows. Changing the filters clears the selection.
  - **All matching**: the header checkbox was ticked, so the action is resolved **on the server** with the current filters (`{ filtres: ... }` in the request body). Unchecking one row switches back to the explicit mode with the loaded rows.
- The two bulk buttons sit on the row of the status selector, at the height of the filters (*Marca com a pagats*, *Marca com a cancel·lats*); they are disabled when there is no selection and always ask for confirmation with `ConfirmDialog`.
- The **delete** action is not one of those buttons: it is the **trash icon** of `src/components/ui/DeleteIconButton.tsx` (the same one that deletes categories, with the red inline SVG), placed in the header to the right of *Crea pagaments*. It is disabled when there is no selection and asks for confirmation with `ConfirmDialog` too.
- The confirmation dialog states how many payments are affected and **disables the confirm button when the operation cannot be carried out** (for example, when the selection contains a payment that is not `PENDENT`).
- The backend accepts either `{ ids: [...] }` or `{ filtres: {...} }` in `PATCH /api/pagaments/paid`, `PATCH /api/pagaments/canceled` and `DELETE /api/pagaments`:
  - `PagamentService.resolveSelection()` turns the request into a Prisma `where` (the filters are validated with the same parser as the query filters).
  - `assertAllPending()` refuses the whole operation (HTTP 400) if any matching payment is not `PENDENT`, so nothing is changed.
  - The update is done with `updateMany` over the `where` (no ids are loaded into memory), and `deleteByWhere` removes the matching payments.
- `src/lib/pagaments-filters.ts` holds `toPagamentsFiltersDto()`, which converts the filter state into the DTO that the bulk endpoints expect.
- `apiDelete()` in `src/lib/api.ts` accepts an optional body (the `DELETE /api/pagaments` endpoint needs the ids or the filters).

## Paying and canceling payments

- `PATCH /api/pagaments/paid` sets `dataPagament` to the current date, so the list shows when the payment was paid.
- `PATCH /api/pagaments/canceled` only changes the status: a canceled payment has no `dataPagament`.
- Both endpoints are **all or nothing**: every payment must exist and be in `PENDENT` state. `PagamentService.assertAllPending()` checks it before writing and answers HTTP 400 (`Tots els pagaments han d'estar en estat PENDENT: N no ho estan.` / `Aquests pagaments no existeixen: …`), so no payment is changed when the selection is not valid. The `updateMany` keeps `estat: PENDENT` as a safety net and the service checks that the number of updated rows matches the number of ids.

## Athletes of a category

- Clicking a row of `CategoriesPage` (or the number in the *Usuaris* column, which is a real button for keyboard users) opens `src/components/categorias/CategoriaAtletesDialog.tsx`, titled `Atletes <tipus>`. Under the number of athletes, the header shows the **details of the category** (`CategoriaResponseDTO.detalls`).
- The modal lists the athletes of that category with `useInfiniteQuery` on `/usuaris/allUsuaris/paginated` and the `categoriaId` filter (same page size, stale time and gc time as `UsuarisPage`).
- Columns: two titleless icon buttons, `Número de soci` (the member number in bold and the full name below it) and `Pagaments pendents` (amber clock + number when `pagamentsPendents > 0`, green tick otherwise, both centered).
- The first button navigates to `/usuaris?numeroSoci=<numeroSoci>` (the *Número de soci* filter) and the second one to `/pagaments?numeroSoci=<numeroSoci>`; both close the modal first. When the user has no `numeroSoci` (legacy), the page is opened without any filter.
- The *Usuaris* counter of the table shows `CategoriaResponseDTO.numUsuarisNoAdmin`: the admin status lives only in the Firebase `admin` claim, so the service filters the category members with `AdminClaimsService.getAdminUids()`. The full list stays in `CategoriaResponseDTO.usuaris` (used by the delete confirmation, which affects every member).

## Deleting categories

- A trash button (`src/components/ui/DeleteIconButton.tsx`, red lines, inline SVG) sits in a second narrow column without a visible header, at the **far right** of the table, and next to the pencil in the mobile cards.
- `ConfirmDialog` asks for confirmation and states explicitly that the users of the category will be left **without a category** (`Usuari.categoriaId` is `ON DELETE SET NULL`), and that `Assigna les categories als usuaris` will only give them an official category if their age fits one.
- `QuotaConfig.categoriaId` and `Ranking.categoriaId` are `ON DELETE RESTRICT`, so a category with quota configs or rankings **cannot be deleted**: the service checks it before deleting and answers HTTP 400 with `No es pot eliminar la categoria «X» perquè té … Cal eliminar-los primer.`, and the frontend disables the confirm button in that case.

## HTTP status codes in categories

- `src/utils/errors.ts` exports `NotFoundError` (404), `InvalidFilterError` and `InvalidCursorError` (400).
- `CategoriaService` throws `NotFoundError('Categoria no trobada.')` from `getById`, so `update`, `setUsers`, `unsetUsers` and `delete` inherit it.
- `CategoriaController.sendError()` answers **404** for a `NotFoundError` and **400** for everything else (validation errors such as an invalid `tipus`, a non-weekday in `diesActivitat` or `horaEntrada > horaSortida`).

## Ordering the categories

- `GET /api/categories` returns the categories in the **logical order of the `TCategoria` enum** (`SUB_8`, `SUB_10`, `SUB_12`, `SUB_14`, `SUB_16`, `SUB_18`, `SUB_20`, `SUB_23`, `SENIOR`, `MASTER`, `G_A_S`, `INDIVIDUAL`, `NO_ATLETA`).
- The order is applied in `CategoriaService.sortByTipus()` (in memory, with `Object.values(TCategoria)`), **not** with `ORDER BY tipus`: the internal order of the PostgreSQL enum is not the logical one, because `SUB_18` was appended at the end with `ALTER TYPE` and comes back last.


## Activity days in categories

- `Categoria.diesActivitat` is a `DiesSetmana[]` (PostgreSQL array of enums) and is **always stored in the canonical order**: `DILLUNS, DIMARTS, DIMECRES, DIJOUS, DIVENDRES`.
- `CategoriaService.normalizeDiesActivitat()` (used by `POST /api/categories/create` and by `PATCH /api/categories/edit/{id}`) does three things:
  - **Case-insensitive**: `DimeCres`, `dimecres` and `DIMECRES` are all accepted and stored as `DIMECRES`.
  - **Validation**: a value that is not a weekday (`SABAT`, `DILLUN`, …) returns HTTP 400 with `El valor «X» no és un dia entre setmana. Els dies d'activitat han de ser: …`. A `diesActivitat` that is not an array returns 400 with `Cal indicar els dies d'activitat.`
  - **Canonical order**: the received days are deduplicated and sorted by the order of the `DiesSetmana` enum, so the client does not have to send them sorted.
- The canonical order comes from `Object.values(DiesSetmana)`, which follows the declaration order in `prisma/schema.prisma`; changing that order in the schema changes the stored order.

## Creating quota configs

- `POST /api/quotaConfigs/create` takes `CreateQuotaConfigDTO` (`nom`, `tipus`, `preuBase`, `categoriaId`). The service always creates the quota **inactive** and with an empty `temporadesAplicada` list; seasons are added later with `PATCH /api/quotaConfigs/addTemporades/{id}`.
- `nom` is unique in the database: a duplicate returns HTTP 400 with `Ja existeix una quota amb el nom «X».` (the service translates the Prisma `P2002` error).
- The frontend opens the creation form in `src/components/quotaConfigs/QuotaConfigDialog.tsx` (native `<dialog>`, blurred backdrop, ESC to close) from the "Nova quota" button in the page header.
- After creating, the frontend invalidates the list and explains that the new quota is inactive. With the default `actives` filter it does not appear in the list at all, so the message offers a "Veure les inactives" button that switches the filter.
- After creating or toggling, the frontend invalidates the **base** query key (`['quotaConfigs', 'infinite', userId]`), never the key that includes the filters. See "Invalidating the filter combinations" below.

## Invalidating the filter combinations

- Each combination of filters is a **separate cache entry** (`['quotaConfigs', 'infinite', userId, filters]`), and the cache is deliberately long-lived (`staleTime` 5 min, `gcTime` 30 min, `refetchOnMount: false`) so that going back to a visited filter does not re-request anything.
- Because of that, a mutation must invalidate **all** the combinations, not only the one that is open. The frontend therefore invalidates the base key (`['quotaConfigs', 'infinite', userId]`), which matches every combination by prefix.
- **Never invalidate with a key that includes the filters** (`['quotaConfigs', 'infinite', userId, filters]`): React Query compares the filter object *structurally*, and the filter values have to match exactly. Invalidating with `categoriaId: ''` does **not** touch the cached entry of `categoriaId: 'cat-X'`, so the new quota would not show up when the user filters by that category (the list would keep the data cached from the previous visit).
- An invalidated combination that is not active is only marked as invalidated; the request happens when the user switches to it, because changing the query key refetches the queries that are stale (and an invalidated query is always stale).
- `UsuarisPage` already follows this rule (`invalidateQueries({ queryKey: ['usuaris'] })`).

## Invalidating the queries that depend on the users

- `src/lib/queryClient.ts` exports `invalidateUsuarisDependents()`: it invalidates `['usuaris']`, `['categories']`, `['pagaments']` and `['rankings']`. Any mutation that creates or deletes a user (or changes its category) **must** call it, or the other lists keep showing stale data (the *Usuaris* counter of `CategoriesPage`, the payments of a deleted user, its rankings).
- The invalidation uses **`refetchType: 'all'`** on purpose: the lists are mounted with `refetchOnMount: false` (to avoid re-requesting the pages already loaded), so with the default `refetchType: 'active'` an inactive list would only be marked as stale and would show the old data when the user opened it again.
- The keys are invalidated **by prefix**, so every combination of filters of each list is refreshed too.
- The prefix `['usuaris']` means **the users list and nothing else**. The auxiliary queries have their own keys (`['cercaFamiliar', …]` for the *Assigna familiar* search and `['numeroSociCheck', …]` for the *Número de soci* check of the registration), because their data has no `pages`.
- To update the cached list **in place** (after saving or deleting a user) use `setQueriesData({ queryKey: ['usuaris', 'infinite'] })`, never the bare `['usuaris']` prefix: the updater assumes the `InfiniteData` shape (`current.pages.map(...)`) and it would throw *Cannot read properties of undefined (reading 'map')* on any query whose data is not a paginated list.
- **Editing** a user (the pencil of the table or the user dialog) updates its row **in place** and calls `invalidateUsuarisDependents()` (`src/lib/queryClient.ts`): the users list (every filter combination), the categories (their *Usuaris* counter), the payments (including the detail dialog, which shows the user's bank data) and the rankings are refreshed.
  - The invalidation of the users list is **essential**: each filter combination is a separate cache entry and the list is mounted with `refetchOnMount: false`, so without it a filter for a value that has just been edited (a name, an email…) would keep showing the data from before the edit. `refetchType: 'all'` refreshes the combinations that are not on screen too.
  - The row that is on screen is **also** updated in place (`setQueriesData`), so the change is visible at once while the list is being refetched.
- The same rule applies to the **other** mutations of the users page (*Assigna familiar*, *Assigna categoria*, *Sense categoria*, the promotion and the deletion): they all call `invalidateUsuarisDependents()`, never a bare `invalidateQueries({ queryKey: ['usuaris'] })` (which would only mark the inactive combinations as stale).

## Invalidating the queries that depend on the remittances

- `src/lib/queryClient.ts` exports `invalidateRemesesDependents()`: it invalidates `['remeses']` and `['pagaments']` with `refetchType: 'all'`. **Every** mutation of a remittance (create, send, reconcile, cancel) has to call it.
- The reason is that a remittance changes the **state of its receipts**: `PENDENT` → `EN_REMESA` when it is created or sent, → `PAGAT`/`RETORNAT` when it is reconciled, and back to `PENDENT` when it is annulled. The payments list would keep showing the old states.
- The prefix `['remeses']` also covers the **detail** of the remittance (`['remeses', 'detall', id]`) and the preview (`['remeses', 'preview', …]`). The detail query has a `staleTime` of 5 minutes, so without the invalidation the dialog would show the old state of the remittance when it is opened again.
- The invalidation is **by prefix**, so every combination of filters of the remittances list and of the payments list is refreshed too (the same rule as "Invalidating the filter combinations").

## Frontend specifics

- The frontend is a Progressive Web App (PWA) configured with `vite-plugin-pwa` (see "The Service Worker (PWA)" below).
  - Manifest is defined in `vite.config.ts`.
  - Icons live in `public/` (`icon-192x192.png`, `icon-512x512.png`, `icon-...-maskable.png`).
- Styling uses Tailwind CSS v4 with a CSS-first configuration in `src/index.css`.
- Routing uses `react-router-dom`; the layout is responsive with a bottom navigation bar on mobile and a sidebar on desktop (`md:` breakpoint).
- Global state uses `AuthContext` (Firebase Auth + backend login) and data fetching uses `@tanstack/react-query`.
- Reusable query loading, error, and empty states live in `src/components/ui/`; shared locale formatting helpers live in `src/lib/format.ts`.
- **All the paginated lists share a single implementation**: the hook `src/hooks/useInfiniteList.ts` (the `useInfiniteQuery` + cursor + `IntersectionObserver`) and the component `src/components/ui/InfiniteListPagination.tsx` (the sentinel and the "Carrega més …" button). The payments page, the user's payments dialog and the two dialogs of a remittance use them through the wrappers `src/components/pagaments/usePagamentsList.ts` and `src/components/pagaments/PagamentsPagination.tsx`; the users page, the quotes page, the remittances page and the athletes dialog of a category use the generic hook and component directly. **Do not** re-implement the infinite scroll in a new list: use `useInfiniteList` + `InfiniteListPagination`.
  - The hook takes the `queryKey` (each combination of filters is a separate cache entry), the `endpoint` and the `params` (the query string that the `buildXxxApiQuery` helpers return, with the leading `?`). It returns `items` (the rows of all the loaded pages), `total`, `sentinelRef` and the state of the query.
  - The hook also offers `loadUntilFound(predicate)`: it goes back to the **first page** and loads the following pages until a row matches the predicate (or the list ends). It is what makes a brand new row (a registered user) show up in the list without the administrator having to load the pages by hand.
  - The shared constants are `PAGE_SIZE` (10), `LIST_STALE_TIME_MS` (5 min) and `LIST_GC_TIME_MS` (30 min): they are the standard of the app. The "els meus pagaments" list is the exception: it uses a stale time of 30 s and `refetchOnMount: true`, because the receipt can have been paid at any moment.
- **Every table header uses the shared `src/components/ui/TableHeader.tsx` component** (`bg-brand-500 text-base font-semibold text-white`: dark blue background, white 16 px titles). The seven tables that use it are `PagamentsPage` (the admin list and *Els meus pagaments*), `CategoriesPage`, `QuotesConfigPage`, `UsuarisPage`, `RankingsPage` and `CategoriaAtletesDialog`. New tables must use it too; do not write a bare `<thead>` with its own classes.
- User profile and administration UI is shared under `src/components/usuaris/`; `/usuaris` is an admin-only route.
- HTTP requests go through `src/lib/api.ts`, which injects the Firebase ID token as `Authorization: Bearer <token>`.
  - `parseJson()` returns `undefined` for a response without body (a `204 No Content`, which is what the `DELETE` endpoints answer) instead of calling `response.json()`, which would throw a `SyntaxError` and make a successful operation look like a failure.
- **The landing page depends on the role**: the administrator lands on the dashboard (`/`), the rest of the members on the **news** (`/noticies`). It applies to the login screen (`LoginPage`), to the root route (`HomeRedirect`) and to the admin-only routes (a member who opens one is sent to the news).
- The navigation differs by role, and **the order is the same in the sidebar and in the bottom bar**:
  - Admin: Inici, Notícies, Rankings, **Usuaris**, Categories, Pagaments, Remeses, Quotes, Perfil.
  - Non-admin: Notícies, Rankings, Pagaments, Perfil.
  - The bottom bar shows at most 4 entries (`primary: true`): for the administrator they are Inici, Notícies, Rankings and Usuaris (the first four of the order); the rest go to the «Més» menu. For a member all four sections fit, so they all go in the bottom bar.
  - The items live in `ALL_NAV_ITEMS` (`src/components/layout/AppLayout.tsx`) and are rendered by both the sidebar and the bottom navigation; the *Usuaris* entry (just below *Inici*) uses the new `UsersIcon` of `src/components/icons.tsx` and is admin-only.

## The responsiveness of the app

- The **breakpoint of the tables is `xl`**, not `md`: with the sidebar open (`md:pl-64`), between `md` and `xl` the content is only ~512 px wide and the tables (which need 52–56 rem) had to be scrolled horizontally. Below `xl` every list shows its **card layout** (`xl:hidden`), and from `xl` the table (`hidden … xl:block`). The seven lists that follow this pattern are the users, the payments (both lists), the quotes, the remittances, the categories and the rankings.
- The **bottom navigation** (`src/components/layout/BottomNav.tsx`, only below `md`) shows at most **4 primary entries** (`primary: true` in `ALL_NAV_ITEMS`); the rest go to the **«Més»** menu, a native `<dialog>` sheet that opens from the bottom (it closes on ESC, on the backdrop and when a section is chosen). The administrator has eight sections and they do not fit on a phone, so the non-primary ones (Perfil, Remeses, Rankings, Categories) are in the sheet.
- The **bottom padding of the layout** is `pb-[calc(5rem+env(safe-area-inset-bottom,0px))]`: the bottom bar is 64 px tall and, on iOS, the home indicator adds the safe area, which used to cover the last rows of the list.
- The **card of a user** (the mobile list of `/usuaris`) puts the **action buttons on their own row**: the checkbox, the avatar and the name share the first row, and the five icon buttons (edit, payments, chevron, admin, delete) go in a second row that wraps (`flex-wrap justify-end`).
- The **tables inside the dialogs** keep a `min-w` only when the columns really need it: the athletes dialog (`min-w-[20rem]`), the user's payments dialog (`min-w-[22rem]`) and the remittance detail (`min-w-[30rem]`).
- The **dialogs with a wide table also have a card list**: below `xl` the table is hidden (`hidden … xl:block`) and the same data is shown as cards (`xl:hidden`), so nothing is lost on a phone. It is the case of the dialog of the probes (`ProvesDialog`), the dialog of the athletes of a ranking (`RankingAtletesDialog`), the athletes of a category (`CategoriaAtletesDialog`), the receipts of a remittance (`RemesaDetallDialog`) and the payments of a user (`UsuariPagamentsDialog`). The card keeps the number of soci and the name next to the mark (or next to the price), and the rest of the data in two columns.
- The **two fields of a range** (the two dates of `DateRangeGroup` and the two years of the season) are **stacked below `sm`**: on a phone the native date picker does not fit in half the width.

## The Service Worker (PWA)

- The frontend is a PWA built with `vite-plugin-pwa` (Workbox, `generateSW`). The configuration is in `apps/mac-pwa-frontend/vite.config.ts`.
- **State**: the assets (JS, CSS, HTML, icons, manifest) are **precached** (42 entries), with `cleanupOutdatedCaches: true`, `clientsClaim: true` and `navigateFallback: 'index.html'`: the deep routes (`/usuaris`, `/remeses`…) also open without connection.
- **Registration**: `registerType: 'prompt'` and `injectRegister: false`. The registration is done by the hook `useRegisterSW` of the component `src/components/pwa/PwaBanners.tsx` (mounted in the layout, `src/components/layout/AppLayout.tsx`), which is the one that shows the notices. The manual `registerSW()` of `main.tsx` was **removed**: it registered the Service Worker twice.
- The notices are **in the flow** (they push the content down) and the component returns `null` when there is nothing to say, so they never cover the title of the page.
- **Versions**: the new Service Worker **waits**: the banner «Hi ha una versió nova disponible» offers *Actualitza ara* (it sends `SKIP_WAITING` and the page is reloaded) or *Ara no*. It never changes under the user's feet.
- **Without connection**: the banner «No tens connexió» (the hook `src/hooks/useOnlineStatus.ts`, with the `online`/`offline` events) and `apiFetch` (`src/lib/api.ts`) translate a network failure into an `ApiError` («No s'ha pogut connectar amb el servidor…») instead of letting a raw `TypeError: Failed to fetch` escape.
- **The API is not cached**: `runtimeCaching: []`. The data of the members (names, IBAN, documents) must not stay in the browser's cache; offline the application opens and asks the server for everything.
- **The manifest**: `id`, `shortcuts` (Usuaris, Pagaments), `categories`, `display_override` and `orientation: 'any'` (it used to force the portrait, but an administrator works with a tablet in landscape).
- **To try it**: `npm run build && npm run preview` (in `npm run dev` there is no Service Worker and the hook is a no-op). The *Application* tab of the browser shows the registered Service Worker and its cache.

## Regenerating PWA icons

If you replace `public/icon.svg`, regenerate the PNG icons with:

```bash
node -e "
const fs=require('fs');
const path=require('path');
const sharp=require('sharp');
const publicDir='apps/mac-pwa-frontend/public';
const svg=fs.readFileSync(path.join(publicDir,'icon.svg'));
(async () => {
  await sharp(svg).resize(192,192).png().toFile(path.join(publicDir,'icon-192x192.png'));
  await sharp(svg).resize(512,512).png().toFile(path.join(publicDir,'icon-512x512.png'));
  await sharp(svg).resize(154,154).extend({top:19,bottom:19,left:19,right:19,background:'#0f2654'}).png().toFile(path.join(publicDir,'icon-192x192-maskable.png'));
  await sharp(svg).resize(410,410).extend({top:51,bottom:51,left:51,right:51,background:'#0f2654'}).png().toFile(path.join(publicDir,'icon-512x512-maskable.png'));
})();
"
```

## Deployment (Vercel + Render)

The project is deployed as **frontend on Vercel** and **backend + database on Render**. The changes that make it possible are already in the code:

- **The backend reads the port from the environment** (`src/index.ts`): `process.env.PORT ?? 3000`, because Render/Koyeb set the port. It also exposes **`GET /health`** (a 200 without touching the database) for the platform's health check.
- **The Firebase service account comes from the environment** (`src/config/firebase.ts`): the variable `FIREBASE_SERVICE_ACCOUNT` holds the whole service account JSON. The file `firebase-service-account.json` is only the fallback for local development (it is not versioned, and its relative path does not work in the compiled code).
- **The build command of Render is `npm install --include=dev && npm --prefix apps/mac-pwa-backend run build`**. The `--include=dev` is **mandatory**: `NODE_ENV=production` makes npm omit the `devDependencies`, and the backend needs three of them at build time (`dotenv`, for `prisma.config.ts`; `prisma`, for the client and the migrations; `typescript`, for `tsc`). Without the flag the build dies with `Cannot find module 'dotenv/config'`.
- **`npm run migrate`** (`apps/mac-pwa-backend`) runs `prisma migrate deploy`: it is the **pre-deploy command** of the Render service, so the schema is applied on every deploy. It runs in the same container as the build, so the CLI is already there.
- **`vercel.json`** (at the root) holds the build of the frontend (`npm --prefix apps/mac-pwa-frontend run build`), the output directory (`apps/mac-pwa-frontend/dist`) and the **SPA rewrite**: every route that is not a file returns `index.html`, so the deep routes (`/noticies`, `/usuaris`…) work when they are opened directly.
  - `"framework": null` ("Other") because the root of the monorepo is not a Vite app: the framework preset is only on `apps/mac-pwa-frontend`.
  - The **install command is `npm install --include=dev`**, for the same reason as in Render: the install is at the root of the monorepo, it also installs the backend (whose `postinstall` runs `prisma generate`, which needs `dotenv` and `prisma`) and the frontend needs `typescript` to run `tsc -b`.
  - The **Root Directory of the Vercel project has to be empty** (the root of the monorepo): the frontend depends on the `shared` package, which is only installed by the workspaces of the root.
- The **environment variables** of the backend: `DATABASE_URL`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_SERVICE_ACCOUNT` (and `PORT`, which the platform sets). The **frontend**: `VITE_API_URL` (the public URL of the API) and the `VITE_FIREBASE_*` ones.
- The **authorized domain** of the frontend must be added in the Firebase console (Authentication → Settings → Authorized domains), otherwise the Google sign-in fails with `auth/unauthorized-domain`.
- The CORS is open (`app.use(cors())`), so the frontend can call the API from any domain ✅.

## Verification

- For frontend changes, run `npm run lint` and `npm run build` in `mac-pwa-frontend/`.
- For backend changes, run `npm run build` in `mac-pwa-backend/`.
- Frontend TypeScript is configured with `noUnusedLocals`, `noUnusedParameters`, and `noFallthroughCasesInSwitch`; unused code can therefore fail the frontend build.
- The root `docker-compose.yml` provides a local PostgreSQL 17 service on host port `5433` for backend development.
