import { createHash } from "node:crypto";
import { CanActivate, ExecutionContext, Injectable, SetMetadata, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { PrismaService } from "./prisma.service";

const PUBLIC_ROUTE = "sehatlink:public";
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);

export interface AuthenticatedActor {
  id: string;
  displayName: string;
  role: "PATIENT" | "DOCTOR" | "CLINIC" | "LAB";
  patientId?: string;
}

export interface AuthenticatedRequest extends Request {
  actor?: AuthenticatedActor;
  sessionId?: string;
}

function sessionCookie(request: Request) {
  const cookie = request.headers.cookie?.split(";").map(item => item.trim()).find(item => item.startsWith("sehatlink_session="));
  return cookie?.slice("sehatlink_session=".length);
}

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [
      context.getHandler(),
      context.getClass()
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = sessionCookie(request);
    if (!token) {
      await this.prisma.auditLog.create({
        data: { action: "UNAUTHENTICATED_ACCESS_DENIED", details: "Protected endpoint denied without a session" }
      });
      throw new UnauthorizedException("Authentication required");
    }

    const tokenHash = createHash("sha256").update(token).digest("hex");
    const session = await this.prisma.session.findFirst({
      where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
      include: { user: { include: { patientProfile: true } } }
    });
    if (!session) {
      await this.prisma.auditLog.create({
        data: { action: "UNAUTHENTICATED_ACCESS_DENIED", details: "Protected endpoint denied for an invalid or expired session" }
      });
      throw new UnauthorizedException("Session is invalid or expired");
    }

    request.actor = {
      id: session.user.id,
      displayName: session.user.displayName,
      role: session.user.role,
      ...(session.user.patientProfile ? { patientId: session.user.patientProfile.id } : {})
    };
    request.sessionId = session.id;
    return true;
  }
}
