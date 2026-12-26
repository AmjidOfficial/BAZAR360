declare module "cloudflare:node" {
  export function handleAsNodeRequest(
    port: number,
    request: Request,
    env?: unknown,
    ctx?: unknown
  ): Promise<Response>;
}

declare module "cloudflare:workers" {
  export const env: any;
}
