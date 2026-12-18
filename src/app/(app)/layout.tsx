import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/app-shell';
import { PortfolioProvider } from '@/components/portfolio-context';
import { AuthGate } from '@/components/auth-gate';

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();

  // Sin sesión por cookie: AuthGate prueba el token guardado en el
  // navegador (para cuando las cookies están bloqueadas) y, si tampoco,
  // muestra la pantalla de acceso. Con cookie válida el renderizado es
  // directo en servidor, como siempre.
  if (!user) return <AuthGate>{children}</AuthGate>;

  return (
    <PortfolioProvider user={{ name: user.name, email: user.email }}>
      <AppShell user={{ name: user.name, email: user.email }}>{children}</AppShell>
    </PortfolioProvider>
  );
}
