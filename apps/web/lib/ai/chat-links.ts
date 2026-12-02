/** Where an account downloads its saved chats, as JSON (app/api/chats/export). */
export const CHATS_EXPORT = "/api/chats/export";

/** Where a shared chat is read: its link's own page, read-only (app/chat/[share]). */
export const sharedChatHref = (share: string) => `/chat/${share}`;
