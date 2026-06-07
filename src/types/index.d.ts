import { TokenPayload } from '../../utils/auth'; // adjust path

declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}