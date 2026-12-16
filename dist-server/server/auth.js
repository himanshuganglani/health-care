"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionAuthGuard = exports.Public = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const prisma_service_1 = require("./prisma.service");
const PUBLIC_ROUTE = "sehatlink:public";
const Public = () => (0, common_1.SetMetadata)(PUBLIC_ROUTE, true);
exports.Public = Public;
function sessionCookie(request) {
    const cookie = request.headers.cookie?.split(";").map(item => item.trim()).find(item => item.startsWith("sehatlink_session="));
    return cookie?.slice("sehatlink_session=".length);
}
let SessionAuthGuard = class SessionAuthGuard {
    reflector;
    prisma;
    constructor(reflector, prisma) {
        this.reflector = reflector;
        this.prisma = prisma;
    }
    async canActivate(context) {
        const isPublic = this.reflector.getAllAndOverride(PUBLIC_ROUTE, [
            context.getHandler(),
            context.getClass()
        ]);
        if (isPublic)
            return true;
        const request = context.switchToHttp().getRequest();
        const token = sessionCookie(request);
        if (!token) {
            await this.prisma.auditLog.create({
                data: { action: "UNAUTHENTICATED_ACCESS_DENIED", details: "Protected endpoint denied without a session" }
            });
            throw new common_1.UnauthorizedException("Authentication required");
        }
        const tokenHash = (0, node_crypto_1.createHash)("sha256").update(token).digest("hex");
        const session = await this.prisma.session.findFirst({
            where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
            include: { user: { include: { patientProfile: true } } }
        });
        if (!session) {
            await this.prisma.auditLog.create({
                data: { action: "UNAUTHENTICATED_ACCESS_DENIED", details: "Protected endpoint denied for an invalid or expired session" }
            });
            throw new common_1.UnauthorizedException("Session is invalid or expired");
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
};
exports.SessionAuthGuard = SessionAuthGuard;
exports.SessionAuthGuard = SessionAuthGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Reflector, prisma_service_1.PrismaService])
], SessionAuthGuard);
