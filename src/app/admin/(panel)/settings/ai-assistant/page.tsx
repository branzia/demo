import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ComponentType, ReactNode, SVGProps } from "react";
import {
  BellAlertIcon,
  BoltIcon,
  ChartBarIcon,
  ChatBubbleLeftRightIcon,
  CubeIcon,
  DevicePhoneMobileIcon,
  DocumentTextIcon,
  LightBulbIcon,
  LinkIcon,
  MegaphoneIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import { CheckCircleIcon, ChevronDownIcon, ClockIcon, EyeIcon, LockClosedIcon, NoSymbolIcon, SparklesIcon as SparklesSolid } from "@heroicons/react/20/solid";
import { can, requireAdmin } from "@/modules/team/access";
import type { Permission } from "@/modules/team/permissions";
import { getSettings } from "@/modules/settings/service";
import { AI_PERMISSION, MCP_PATH, publicOrigin } from "@/modules/ai/oauth";
import { connections, isPublicLink } from "@/modules/ai/connections";
import { disconnectApp } from "@/modules/ai/admin-actions";
import { PageHeader } from "@/components/ui";
import { ClusterLayout } from "@/components/admin/cluster-nav";
import { SETTINGS_NAV } from "@/components/admin/cluster-nav";
import { ActionModal } from "@/components/admin/action-modal";
import { ago } from "@/components/admin/time";
import { ConnectGuide } from "./connect-guide";

export const metadata: Metadata = { title: "AI assistant" };

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const card = "overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-gray-950/5";

const BENEFITS: [Icon, string, string][] = [
  [BoltIcon, "Answers in seconds", "No clicking through pages. Ask in your own words and get the answer straight away."],
  [DevicePhoneMobileIcon, "From anywhere", "Works in the Claude or ChatGPT app on your phone, at the shop, at home or on the road."],
  [BellAlertIcon, "Nothing slips through", "Quickly spot orders waiting on you, proofs not yet approved and quotes not answered."],
  [ChartBarIcon, "Smarter decisions", "See sales, cash to collect, stock and broadcast results together, and ask “why” or “what next”."],
];

const TOPICS: [Permission, Icon, string, string[]][] = [
  ["orders.view", ShoppingBagIcon, "Orders & money", [
    "How is business today and this month?",
    "Which orders are waiting for us to act?",
    "Which proofs are still waiting for customer approval?",
    "Show me the details of our latest order.",
    "Find all orders for Priya.",
    "How much cash on delivery is still to collect?",
    "List this week's unpaid orders.",
  ]],
  ["quotes.view", DocumentTextIcon, "Quotes & enquiries", [
    "Any new quote requests?",
    "Which quotes have we sent but not won yet?",
    "Summarise this week's enquiries by product.",
  ]],
  ["catalog.view", CubeIcon, "Products & stock", [
    "Which products are below 10 in stock?",
    "What is the price of our best-selling T-shirt?",
    "Which items are not available right now?",
  ]],
  ["whatsapp.view", MegaphoneIcon, "WhatsApp broadcasts", [
    "How did the last WhatsApp broadcast do?",
    "What did our broadcasts cost this month?",
    "Which campaign had the best read rate?",
  ]],
];

const ROUTINES: [string, string][] = [
  ["Morning check", "Give me today's shop summary and list the orders that need action first."],
  ["End of day", "What came in today, what is still pending, and how much cash on delivery is left to collect?"],
  ["Before a broadcast", "How did our last 3 broadcasts perform, and which one got the most replies?"],
  ["Customer on the phone", "Find orders for 98xxxxxx12 and tell me the status of the latest one."],
];

const TIPS = [
  "Be specific: mention an order number, a customer name or a time period like “this week”.",
  "Ask follow-ups: “only the courier ones”, “sort by amount”, “why is that one late?”.",
  "Ask it to write things for you: “draft a polite WhatsApp reminder for these unpaid orders”. Copy and send it yourself.",
  "If something looks off, open the order in the admin. The admin is always the final word.",
];

const FAQ: [string, string][] = [
  ["Can it change, delete or send anything?", "No. It can only read. Orders, prices, customers and messages can only be changed here in the admin or the shop app."],
  ["Can anyone else connect to our shop?", "No. Every connection needs an admin to sign in and approve it, and only admins whose role has “AI assistant” can do that. Strangers cannot get in."],
  ["What can my staff see?", "Only what their role allows. A role without Orders will not see orders through the AI either."],
  ["Where does our data go?", "When you ask a question, the answer (for example an order with the customer's name and phone) is sent to Claude or ChatGPT to show you. Use it on your own account, and don't share chats that contain customer details."],
  ["I lost my phone or a staff member left. What now?", "Click Disconnect next to the app on this page, or switch the admin off in Team. Their access stops immediately."],
  ["Why did it ask me to sign in again?", "For safety, an app that has not been used for 30 days must sign in and be approved again."],
  ["Do I need a paid Claude or ChatGPT plan?", "Claude: the Free plan allows one custom connector; paid plans allow more. ChatGPT: Developer mode is only available on some plans. Check your plan in ChatGPT settings."],
  ["It says it can't connect or reach the server", "Make sure you copied the link from the live website (not a test copy on a computer), and that it starts with https://. Then remove the connector and add it again."],
  ["Does it work on my phone?", "Yes. Connect once on a computer as above. The connection then also works in the Claude or ChatGPT phone app signed in to the same account."],
];

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function connectApps(store: string) {
  const name = `<b>${escape(store)}</b>`;
  return [
    {
      key: "claude",
      name: "Claude",
      steps: [
        "Open <b>claude.ai</b> (or the Claude desktop app) on a computer and sign in.",
        "In the left menu click <b>Customize</b>, then <b>Connectors</b>.",
        "Click <b>+ Add</b>, then <b>Add custom connector</b>.",
        `Name: ${name}. URL: paste the link above. Click <b>Continue</b>.`,
        "For sign-in choose <b>Sign in now</b>. If it asks about the OAuth client, choose <b>Register automatically</b>. Click <b>Add</b>.",
        "Our sign-in page opens. Sign in with your admin email and password, then click <b>Approve</b>.",
        `In a chat, click <b>+</b> → <b>Connectors</b>, make sure ${name} is on, and start asking.`,
      ],
      note: "On a Claude <b>Team or Enterprise</b> plan, only the workspace Owner can add it: <b>Organization settings → Connectors → Add → Custom → Web</b>. Each person then connects with their own sign-in. Claude Free allows one custom connector.",
    },
    {
      key: "chatgpt",
      name: "ChatGPT",
      steps: [
        "Open <b>chatgpt.com</b> on a computer and sign in.",
        "Go to <b>Settings → Apps</b> → <b>Advanced settings</b> and turn on <b>Developer mode</b> (one time only).",
        "Click <b>+</b> next to Apps and choose <b>Add custom MCP server</b> (older screens say <b>Create</b>).",
        `Name: ${name}. URL: paste the link above. Authentication: <b>OAuth</b>.`,
        "Tick that you trust this app and click <b>Create</b>.",
        "Our sign-in page opens. Sign in with your admin email and password, then click <b>Approve</b>.",
        `In a new chat, click <b>+</b>, pick ${name} and start asking.`,
      ],
      note: "Developer mode is only on some ChatGPT plans, and ChatGPT renames these menus often. If a name doesn't match, look for <b>Developer mode</b> and <b>custom MCP server</b> in Settings.",
    },
  ];
}

function Section({ icon: IconCmp, title, description, children }: { icon: Icon; title: string; description?: string; children: ReactNode }) {
  return (
    <section className={card}>
      <div className="flex items-center gap-3 border-b border-gray-950/5 px-5 py-4">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
          <IconCmp className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-gray-950">{title}</h3>
          {description && <p className="text-xs text-gray-500">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

const shortDate = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" });

/**
 * Connect Claude / ChatGPT to the shop's AI assistant (/mcp/shop) and see or disconnect
 * connected apps. Admins see their own connections; admins who can edit the team see everyone's.
 */
export default async function AiAssistantPage() {
  const admin = await requireAdmin(AI_PERMISSION);
  const [settings, h, list] = await Promise.all([getSettings(), headers(), connections(admin)]);
  const link = publicOrigin(h) + MCP_PATH;
  const showAdmin = can(admin, "team.edit");
  const topics = TOPICS.filter(([permission]) => can(admin, permission));

  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Settings", href: "/admin/settings/general" }, { label: "AI assistant" }]} title="AI assistant" />
      <ClusterLayout items={SETTINGS_NAV}>
        <div className="@container"><div className="grid grid-cols-1 gap-6 @5xl:grid-cols-[minmax(0,1fr)_320px] @5xl:items-start">
          <div className="space-y-6">
            <section className={card}>
              <div className="flex items-start gap-3 p-5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gray-900 text-white">
                  <SparklesIcon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-gray-950">Ask Claude or ChatGPT about your shop</h3>
                  <p className="mt-0.5 text-xs text-gray-500">
                    Connect your shop to Claude or ChatGPT once, then just ask: “which orders need action?”, “what&apos;s low on stock?”. It reads your live orders, quotes, products
                    and broadcasts. Read-only: it can&apos;t change, delete or send anything.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 px-5 pb-5 @xl:grid-cols-2">
                {BENEFITS.map(([IconCmp, title, text]) => (
                  <div key={title} className="flex items-start gap-3 rounded-xl bg-gray-50 p-3 ring-1 ring-gray-950/5">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                      <IconCmp className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-950">{title}</p>
                      <p className="mt-0.5 text-xs text-gray-500">{text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <Section icon={LinkIcon} title="How to connect" description="One time, about 2 minutes. Do it on a computer. It then works on your phone too.">
              <ConnectGuide link={link} linkIsPublic={isPublicLink(link)} apps={connectApps(settings.store_name)} />
            </Section>

            <Section icon={ChatBubbleLeftRightIcon} title="What you can ask" description="Type it in your own words. These are just ideas.">
              {topics.length === 0 ? (
                <p className="px-5 py-6 text-sm text-gray-500">
                  Your role doesn&apos;t include any shop sections yet. Ask the shop owner to add Orders, Quotes, Catalog or WhatsApp to your role.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-4 p-5 @2xl:grid-cols-2">
                  {topics.map(([, IconCmp, title, questions]) => (
                    <div key={title} className="rounded-xl ring-1 ring-gray-950/5">
                      <div className="flex items-center gap-2 border-b border-gray-950/5 px-4 py-2.5">
                        <IconCmp className="size-4 text-gray-400" />
                        <p className="text-sm font-semibold text-gray-950">{title}</p>
                      </div>
                      <ul className="space-y-1.5 px-4 py-3">
                        {questions.map((q) => (
                          <li key={q} className="text-sm text-gray-700">“{q}”</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
              <div className="border-t border-gray-950/5 px-5 py-4">
                <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Handy daily routines</p>
                <ul className="mt-2 divide-y divide-gray-950/5 rounded-xl ring-1 ring-gray-950/5">
                  {ROUTINES.map(([w, ask]) => (
                    <li key={w} className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:gap-3">
                      <span className="w-40 shrink-0 text-sm font-semibold text-gray-950">{w}</span>
                      <span className="text-sm text-gray-700">“{ask}”</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Section>

            <Section icon={LightBulbIcon} title="Tips for better answers">
              <ul className="space-y-2 p-5">
                {TIPS.map((tip) => (
                  <li key={tip} className="flex items-start gap-3 text-sm text-gray-700">
                    <CheckCircleIcon className="mt-0.5 size-4 shrink-0 text-primary-500" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </Section>

            <Section icon={ShieldCheckIcon} title="Safety & common questions">
              <div className="divide-y divide-gray-950/5">
                {FAQ.map(([q, a]) => (
                  <details key={q} className="group px-5 py-3">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-gray-950">
                      {q}
                      <ChevronDownIcon className="size-4 shrink-0 text-gray-400 transition group-open:rotate-180" />
                    </summary>
                    <p className="mt-2 text-sm text-gray-600">{a}</p>
                  </details>
                ))}
              </div>
            </Section>
          </div>

          <aside className="space-y-6 @5xl:sticky @5xl:top-20">
            <section className={card}>
              <div className="flex items-center justify-between border-b border-gray-950/5 px-5 py-4">
                <h3 className="text-sm font-semibold text-gray-950">Connected apps</h3>
                <span className="text-xs text-gray-400">
                  {list.length} {list.length === 1 ? "app" : "apps"}
                </span>
              </div>
              {list.length === 0 ? (
                <div className="flex flex-col items-center px-5 py-10 text-center">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-gray-100 text-gray-400">
                    <SparklesIcon className="size-5" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-gray-700">Nothing connected yet</p>
                  <p className="mt-0.5 text-xs text-gray-500">Apps you approve show up here.</p>
                </div>
              ) : (
                <ul className="divide-y divide-gray-950/5">
                  {list.map((c) => (
                    <li key={`${c.adminId}|${c.clientId}`} className="flex items-center gap-3 px-5 py-3">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500">
                        <SparklesSolid className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-gray-950">{c.app}</p>
                        <p className="truncate text-xs text-gray-500">
                          {showAdmin && `${c.admin} · `}Since {shortDate(c.since)} · active {ago(c.last)}
                        </p>
                      </div>
                      <ActionModal
                        label="Disconnect"
                        title={`Disconnect ${c.app}?`}
                        description="It will need to sign in and be approved again."
                        submitLabel="Disconnect"
                        submitVariant="danger"
                        action={disconnectApp.bind(null, c.adminId, c.clientId)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={`${card} px-5 py-4`}>
              <h3 className="text-sm font-semibold text-gray-950">Who can connect</h3>
              <ul className="mt-2 space-y-2 text-xs text-gray-500">
                <li className="flex gap-2"><LockClosedIcon className="size-4 shrink-0 text-gray-400" />Only admins whose role has “AI assistant” (Team → Roles).</li>
                <li className="flex gap-2"><EyeIcon className="size-4 shrink-0 text-gray-400" />Each person only sees the sections their role allows.</li>
                <li className="flex gap-2"><NoSymbolIcon className="size-4 shrink-0 text-gray-400" />Switching an admin off or removing “AI assistant” disconnects their apps straight away.</li>
                <li className="flex gap-2"><ClockIcon className="size-4 shrink-0 text-gray-400" />Apps not used for 30 days must sign in again.</li>
              </ul>
            </section>
          </aside>
        </div></div>
      </ClusterLayout>
    </>
  );
}
