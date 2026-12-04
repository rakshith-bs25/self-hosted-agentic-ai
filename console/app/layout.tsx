import type { ReactNode } from "react";

export const metadata = {
  title: "Purplelab",
  description: "Self-hosted security lab for AI agents",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: "2rem" }}>
        {children}
      </body>
    </html>
  );
}
