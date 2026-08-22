declare namespace NodeJS {
  interface ProcessEnv {
    [key: string]: string | undefined;
    NODE_ENV?: 'development' | 'production' | 'test';
    PORT?: string;
    JWT_SECRET?: string;
    DATABASE_URL?: string;
    REDIS_URL?: string;
    CORS_ORIGIN?: string;
  }
  interface Process {
    env: ProcessEnv;
  }
}

declare var process: NodeJS.Process;

declare module 'express' {
  export interface Request {
    headers: Record<string, string | string[] | undefined>;
    body?: any;
    params?: any;
    query?: any;
    user?: any;
  }
  export interface Response {
    status(code: number): this;
    json(data: any): this;
    send(data: any): this;
    setHeader(name: string, value: string): this;
  }
  export type NextFunction = (err?: any) => void;
  export type RequestHandler = (req: Request, res: Response, next: NextFunction) => any;
  
  export interface Router {
    get(path: string, ...handlers: RequestHandler[]): this;
    post(path: string, ...handlers: RequestHandler[]): this;
    put(path: string, ...handlers: RequestHandler[]): this;
    patch(path: string, ...handlers: RequestHandler[]): this;
    delete(path: string, ...handlers: RequestHandler[]): this;
    use(...args: any[]): this;
  }

  export interface Application {
    use(...args: any[]): this;
    get(path: string, ...handlers: RequestHandler[]): this;
    post(path: string, ...handlers: RequestHandler[]): this;
    listen(port: number | string, callback?: () => void): any;
  }

  function express(): Application;
  namespace express {
    export function Router(): Router;
    export function json(options?: any): RequestHandler;
    export function urlencoded(options?: any): RequestHandler;
  }
  export default express;
}

declare module 'jsonwebtoken' {
  export function verify(token: string, secretOrPublicKey: string | Buffer, options?: any): any;
  export function sign(payload: string | object | Buffer, secretOrPrivateKey: string | Buffer, options?: any): string;
  const jwt: {
    verify: typeof verify;
    sign: typeof sign;
  };
  export default jwt;
}

declare module 'cors' {
  export default function cors(options?: any): any;
}

declare module 'helmet' {
  export default function helmet(options?: any): any;
}

declare module 'express-rate-limit' {
  export function rateLimit(options?: any): any;
  export default rateLimit;
}

declare module 'bcryptjs' {
  export function hash(s: string, salt: number | string): Promise<string>;
  export function compare(s: string, hash: string): Promise<boolean>;
  const bcrypt: {
    hash: typeof hash;
    compare: typeof compare;
  };
  export default bcrypt;
}

declare module 'winston' {
  export const format: any;
  export const transports: any;
  export function createLogger(options?: any): any;
  const winston: {
    format: any;
    transports: any;
    createLogger: typeof createLogger;
  };
  export default winston;
}

declare module 'socket.io' {
  export class Server {
    constructor(server: any, options?: any);
    on(event: string, callback: (socket: any) => void): void;
    emit(event: string, data: any): void;
  }
}
