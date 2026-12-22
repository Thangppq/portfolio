// Turns the owner's email and password into a login key. This slow step runs on the
// owner's own device: the password itself is never sent, and the free server plan
// has too little processing time to do it safely.
const ITERATIONS=600000; // OWASP's current minimum for PBKDF2-HMAC-SHA256.
const bytes=text=>new TextEncoder().encode(text);
export const hex=buffer=>[...new Uint8Array(buffer)].map(value=>value.toString(16).padStart(2,'0')).join('');

export async function deriveKey(email,password) {
  const secret=await crypto.subtle.importKey('raw',bytes(password.normalize('NFKC')),'PBKDF2',false,['deriveBits']);
  const salt=bytes(`forest-portfolio:${email.trim().toLowerCase()}`);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITERATIONS},secret,256));
}

// Only this hash is stored, so reading the database does not reveal a working key.
export const hashKey=async key=>hex(await crypto.subtle.digest('SHA-256',bytes(key)));
