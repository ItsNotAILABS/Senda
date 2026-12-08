export declare function handleService(
  request: Request,
  options?: {
    env?: Record<string, string | undefined>;
    queryFactory?: () => Promise<(sql: string, params: unknown[]) => Promise<any[]>>;
  }
): Promise<Response>;
