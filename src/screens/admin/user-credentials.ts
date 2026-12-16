// The credentials of a user to hand over: the link with the token (the store opens the service by it) and the PIN.

// A random token: 32 hex digits.
export function newToken(random: (a: Uint8Array) => Uint8Array = a => crypto.getRandomValues(a)) {
 return Array.from(random(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
}
// A random PIN of 5 digits (bytes past 249 are drawn again: every digit equally likely).
export function newPin(random: (a: Uint8Array) => Uint8Array = a => crypto.getRandomValues(a)) {
 let out = "";
 while (out.length < 5) for (const b of random(new Uint8Array(8))) if (b < 250 && out.length < 5) out += String(b % 10);
 return out;
}
// The link opens the service with the user's token; the PIN is still entered on the login screen.
export function loginLink(origin: string, token: string) { return `${origin}/?${new URLSearchParams({ user_token: token })}`; }
// The text for the clipboard: the link on the first line, the PIN on the second (none when it is not known).
export function credentialsText(origin: string, token: string, pin: string | null) {
 return pin ? `${loginLink(origin, token)}\nПИН: ${pin}` : loginLink(origin, token);
}
