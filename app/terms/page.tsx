import { LegalPage } from "@/components/LegalPage";

const TERMS_SECTIONS = [
  {
    title: "Acceptance of terms",
    body: [
      "By accessing or using RoBase, you agree to these Terms of Service. If you do not agree, do not use the service.",
      "These terms are placeholder terms and should be replaced with final business-specific language before public launch.",
    ],
  },
  {
    title: "Use of the service",
    body: [
      "RoBase allows users to connect Roblox experiences and manage DataStore content through authorized API access. You are responsible for ensuring that you have permission to use any Roblox account, universe, API key, or data you connect to the service.",
      "You agree not to misuse the service, attempt unauthorized access, interfere with platform operations, or violate applicable law, Roblox platform rules, or the rights of others.",
    ],
  },
  {
    title: "Account and security responsibilities",
    body: [
      "You are responsible for maintaining the confidentiality of your login credentials and for any activity that occurs under your account. If you believe your account or API keys have been compromised, you should revoke and replace them immediately.",
      "RoBase may suspend or restrict access to protect the service, investigate abuse, or comply with legal requirements.",
    ],
  },
  {
    title: "Disclaimers and limitation of liability",
    body: [
      "The service is provided on an \"as is\" and \"as available\" basis without warranties of any kind, whether express or implied, to the fullest extent permitted by law.",
      "To the fullest extent permitted by law, RoBase and its operators are not liable for indirect, incidental, special, consequential, or punitive damages, or for any loss of data, profits, or business opportunity arising from your use of the service.",
    ],
  },
  {
    title: "Changes and contact",
    body: [
      "These terms may be updated from time to time. Continued use of the service after updated terms are posted constitutes acceptance of the revised terms.",
      "Add your legal entity name, governing law, and contact email here when you replace this placeholder copy with final terms.",
    ],
  },
] as const;

export default function TermsPage() {
  return (
    <LegalPage
      intro="These Terms of Service govern your access to and use of RoBase, including the website, application, and related services."
      sections={TERMS_SECTIONS.map((section) => ({
        body: [...section.body],
        title: section.title,
      }))}
      title="Terms of Service"
      updatedAt="April 17, 2026"
    />
  );
}
