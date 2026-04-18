import { LegalPage } from "@/components/LegalPage";

const PRIVACY_SECTIONS = [
  {
    title: "Information you provide",
    body: [
      "RoBase may collect account information you choose to provide, including your Roblox identity through OAuth and any universe IDs or experience metadata you connect to the product.",
      "When you add a Roblox place, the Open Cloud API key you provide is stored server-side in encrypted form. It is used only to fulfill your requests to browse and edit your own DataStores.",
    ],
  },
  {
    title: "How information is used",
    body: [
      "We use your information to authenticate your account, display your connected places, and send server-side requests to Roblox on your behalf. We do not expose stored API keys back to the browser after they are submitted.",
      "Basic technical logs may be retained to maintain service reliability, investigate abuse, and diagnose product issues.",
    ],
  },
  {
    title: "Sharing and disclosure",
    body: [
      "RoBase does not sell your personal information. Information may be shared with service providers that host or support the product, such as infrastructure, authentication, and database vendors, only as needed to operate the service.",
      "We may also disclose information when required by law or to protect the security, rights, or property of RoBase, its users, or third parties.",
    ],
  },
  {
    title: "Data retention and security",
    body: [
      "We retain account and connected-place data for as long as reasonably necessary to operate the service or comply with legal obligations. You may request deletion of your account data by contacting the operator of the service.",
      "While we apply reasonable administrative, technical, and organizational safeguards, no system can guarantee absolute security.",
    ],
  },
  {
    title: "Contact",
    body: [
      "This is placeholder legal copy and should be replaced with final counsel-reviewed language before broad public release. If you need to provide a contact point, add your business email or support channel here.",
    ],
  },
] as const;

export default function PrivacyPage() {
  return (
    <LegalPage
      intro="This Privacy Policy explains in general terms how RoBase collects, uses, and protects information when you use the service."
      sections={PRIVACY_SECTIONS.map((section) => ({
        body: [...section.body],
        title: section.title,
      }))}
      title="Privacy Policy"
      updatedAt="April 17, 2026"
    />
  );
}
