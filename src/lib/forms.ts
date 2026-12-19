/** Types only. Both the server actions and the client forms use them. */

import type { CardFace } from "@/lib/cards/engine";
import type { CardKind } from "@/lib/cards/kind";

export type LoginState = { error: string };

export type JoinState = { error: string };

export type SignupState = { error: string };

export type FormState = { error: string; ok: string };

export type RateState = { error: string; done: boolean; rating: number };

export const emptyRateState: RateState = { error: "", done: false, rating: 0 };

export type CounterMember = {
  serial: string;
  name: string;
  code: string;
  stamps: number;
  needed: number;
  reward: string;
  ready: boolean;
  codeUrl: string;
  kind: CardKind;
  used: boolean;
  /** Coupon only. 0 means no expiry. */
  expiresMs: number;
  couponDetails: string;
  /** The shared display shape. The counter UI reads this. */
  face: CardFace;
};

export type CounterState = {
  error: string;
  note: string;
  push: string;
  member: CounterMember | null;
  /** The visit just written, when it can still be undone. */
  undo: { id: string; expiresMs: number } | null;
  /** Changes on every action, so the form can clear after each result. */
  at: number;
};

export const emptyCounterState: CounterState = {
  error: "",
  note: "",
  push: "",
  member: null,
  undo: null,
  at: 0,
};

export const emptyFormState: FormState = { error: "", ok: "" };
