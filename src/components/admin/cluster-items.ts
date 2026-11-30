import type { ClusterItem } from "./cluster-nav";

/** Sub-navigation lists used by server-rendered cluster layouts (Instagram, WhatsApp). */
export const INSTAGRAM_NAV: ClusterItem[] = [
  { label: "Dashboard", href: "/admin/instagram/dashboard", icon: "home" },
  { label: "Posts & Reels", href: "/admin/instagram/posts-reels", icon: "photo" },
  { label: "Inbox", href: "/admin/instagram/inbox", icon: "inbox" },
  { label: "Comments", href: "/admin/instagram/comments", icon: "comment" },
  { label: "Contacts", href: "/admin/instagram/contacts", icon: "contacts" },
  { label: "All Automations", href: "/admin/instagram/automations", icon: "squares", group: "Automation" },
  { label: "Comment Automations", href: "/admin/instagram/comment-automations", icon: "comment", group: "Automation", match: ["/admin/instagram/comment-automations", "/admin/instagram/automation-setup"] },
  { label: "DM Auto Reply", href: "/admin/instagram/dm-auto-reply", icon: "dm", group: "Automation" },
  { label: "Chat Menu", href: "/admin/instagram/chat-menu", icon: "menu", group: "Automation" },
];

export const WHATSAPP_NAV: ClusterItem[] = [
  { label: "Dashboard", href: "/admin/whatsapp/dashboard", icon: "home" },
  { label: "Broadcasts", href: "/admin/whatsapp/broadcasts", icon: "plane" },
  { label: "Contacts", href: "/admin/whatsapp/contacts", icon: "contacts" },
  { label: "Groups", href: "/admin/whatsapp/groups", icon: "group" },
  { label: "Templates", href: "/admin/whatsapp/templates", icon: "document" },
  { label: "Activity", href: "/admin/whatsapp/activity", icon: "log" },
];
