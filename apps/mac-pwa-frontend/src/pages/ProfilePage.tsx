import { useAuth } from '../hooks/useAuth';
import { getUsuariDisplayName } from '../lib/usuari';
import { UsuariAvatar } from '../components/usuaris/UsuariAvatar';
import { UsuariDetails } from '../components/usuaris/UsuariDetails';
import { FirebaseTokenPanel } from '../components/usuaris/FirebaseTokenPanel';

export function ProfilePage() {
  const { user } = useAuth();

  if (!user) return null;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">El meu perfil</h1>
        <p className="mt-1 text-sm text-text-secondary">Totes les dades associades al teu compte.</p>
      </header>

      <div className="overflow-hidden rounded-2xl border border-brand-100 bg-surface">
        <div className="flex items-center gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
          <UsuariAvatar usuari={user} size="lg" />
          <div className="min-w-0">
            <p className="break-words font-semibold text-text">{getUsuariDisplayName(user)}</p>
            <p className="break-words text-sm text-text-secondary">{user.emailPrincipal}</p>
          </div>
        </div>
        <UsuariDetails usuari={user} />
      </div>

      <FirebaseTokenPanel userId={user.id} />
    </div>
  );
}
