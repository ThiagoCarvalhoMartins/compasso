import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { FAQ, LandingPage } from "./pages/Landing";

/** Usado só no build (scripts/prerender.mjs): HTML da landing e os dados estruturados da raiz. */
export const SITE_URL = "https://agendaemritmo.com.br";

export function renderLanding() {
  return renderToStaticMarkup(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>,
  );
}

export function structuredData() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Compasso: Agenda em Ritmo",
      alternateName: "Compasso",
      url: `${SITE_URL}/`,
      inLanguage: "pt-BR",
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "Compasso: Agenda em Ritmo",
      url: `${SITE_URL}/`,
      applicationCategory: "LifestyleApplication",
      operatingSystem: "Web, Android, iOS",
      inLanguage: "pt-BR",
      description:
        "Agenda em blocos de tempo que mostra em tempo real o bloco atual, avisa as transições e acompanha hábitos e constância.",
      offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: { "@type": "Answer", text: f.answer },
      })),
    },
  ];
}
