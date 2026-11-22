import { en } from "./messages/en";
import { hi } from "./messages/hi";

export type MessageKey = keyof typeof en;

export const dictionary: Record<"en" | "hi", Record<MessageKey, string>> = { en, hi };
