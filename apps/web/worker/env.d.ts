// Worker のバインディングの型（wrangler.jsonc と合わせる）
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
  }
}

type Env = Cloudflare.Env;
