import { createRequire } from 'module';
import { JWT, type JWTOptions } from 'google-auth-library';

const require = createRequire(import.meta.url);

const appModule = require('firebase-admin/app');
const authModule = require('firebase-admin/auth');

// Carregar les credencials
const serviceAccountModule = require('../../firebase-service-account.json');
const serviceAccount = (serviceAccountModule.default || serviceAccountModule) as ServiceAccountJson;

// El contingut del fitxer de compte de servei de Firebase.
interface ServiceAccountJson {
    project_id?: string;
    client_email: string;
    private_key: string;
    private_key_id?: string;
}

// Els àmbits que demana Firebase Admin per autenticar-se. Són els mateixos que
// fa servir internament la biblioteca (lib/app/credential-internal.js).
const SCOPES = [
    'https://www.googleapis.com/auth/cloud-platform',
    'https://www.googleapis.com/auth/firebase.database',
    'https://www.googleapis.com/auth/firebase.messaging',
    'https://www.googleapis.com/auth/identitytoolkit',
    'https://www.googleapis.com/auth/userinfo.email',
];

// La credencial del compte de servei.
//
// Es crea amb `cert()` perquè firebase-admin la reconegui com a credencial de compte
// de servei: del seu tipus en depenen el projectId, el correu del compte i, sobretot,
// la signatura local dels tokens (la que fa servir `setCustomUserClaims`).
const credential = appModule.cert(serviceAccount);

// Client JWT modern. La credencial de firebase-admin obté els tokens d'accés amb
// `GoogleAuth.fromJSON()`, una API obsoleta que escriu un avís de depreciació a la
// consola cada vegada que es demana un token. El constructor `JWT` fa el mateix
// servei i sense cap avís.
const jwtOptions: JWTOptions = {
    email: serviceAccount.client_email,
    key: serviceAccount.private_key,
    scopes: SCOPES,
};

// El identificador de la clau és opcional: només s'hi posa si el fitxer el té.
if (serviceAccount.private_key_id) {
    jwtOptions.keyId = serviceAccount.private_key_id;
}

const jwt = new JWT(jwtOptions);

// La credencial només fa servir `getGoogleAuth()` per obtenir el client que demana
// els tokens d'accés, de manera que se substitueix pel client JWT. La resta de la
// credencial (la signatura local dels tokens, el projectId i el correu del compte de
// servei) queda intacta.
credential.getGoogleAuth = () => ({
    getClient: async () => jwt,
    getAccessToken: async () => (await jwt.getAccessToken()).token,
});

export const firebaseApp = appModule.getApps().length
    ? appModule.getApp()
    : appModule.initializeApp({
        credential,
        // Es passen explícitament perquè no depenguin del tipus concret de la
        // credencial: el verificador de tokens necessita el projectId per validar
        // l'audiència i el signador necessita el correu del compte de servei.
        projectId: serviceAccount.project_id,
        serviceAccountId: serviceAccount.client_email,
    });

// Mantiene una interfaz comun para los servicios y middlewares de la aplicacion.
export const firebaseAdmin = {
    auth: () => authModule.getAuth(firebaseApp)
};
