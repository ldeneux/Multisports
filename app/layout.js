// Polices hébergées dans le projet (paquets @fontsource) : plus aucun appel à Google
// Fonts pendant le build (next/font/google plantait quand Google renvoie des URLs de
// police sans extension) ni dans le navigateur des visiteurs.
import "@fontsource/archivo-black/latin-400.css";
import "@fontsource/source-sans-3/latin-400.css";
import "@fontsource/source-sans-3/latin-600.css";
import "@fontsource/source-sans-3/latin-700.css";
import "./globals.css";

export const metadata = {
  title: "Sport Famille",
  description: "Calendriers, résultats, statistiques et diplômes sportifs de Candice, Amandine et Julia.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Sport Famille",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body className="font-body min-h-screen">{children}</body>
    </html>
  );
}
