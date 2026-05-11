import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Agora Vai",
  description: "Lista de tarefas com lembretes no browser.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
        {children}
      </body>
    </html>
  );
}
