import { Controller, Get, Headers, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  otpSendSchema,
  otpVerifySchema,
  refreshTokenSchema,
  telegramAuthSchema,
  type OtpSendInput,
  type OtpVerifyInput,
  type RefreshTokenInput,
  type TelegramAuthInput,
} from '@shifobook/shared';
import type { Request, Response } from 'express';
import { REFRESH_COOKIE_NAME, REFRESH_COOKIE_PATH } from '../../common/constants';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ZodBody } from '../../common/decorators/zod.decorators';
import { AppError } from '../../common/errors/app-error';
import type { JwtUser } from '../../common/interfaces/jwt-user.interface';
import {
  AuthService,
  type OtpSendResult,
  type PublicUser,
  type TelegramLoginResult,
} from './auth.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Post('telegram')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Authenticate a Telegram Mini App user',
    description:
      'Verifies initData HMAC-SHA256. Existing users receive JWTs. A verified Telegram user ' +
      'without a linked phone receives a 10-minute telegramLinkToken for POST /auth/otp/verify.',
  })
  async telegram(
    @ZodBody(telegramAuthSchema) body: TelegramAuthInput,
    @Headers('x-telegram-dev-secret') devSecret: string | undefined,
    @Headers('x-telegram-dev-user') devUser: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TelegramLoginResult> {
    const result = await this.authService.loginWithTelegram(
      body,
      this.clientIp(request),
      devSecret,
      devUser,
    );
    if ('accessToken' in result) {
      this.setRefreshCookie(response, result.refreshToken);
    }
    return result;
  }

  @Public()
  @Post('otp/send')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send an Eskiz.uz SMS OTP',
    description:
      'Rate-limited to 3 requests per 10 minutes. In development the OTP is console-logged and ' +
      'returned as devCode; production responses never contain the code.',
  })
  async sendOtp(
    @ZodBody(otpSendSchema) body: OtpSendInput,
    @Req() request: Request,
  ): Promise<OtpSendResult> {
    return this.authService.sendOtp(body, this.clientIp(request));
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify an SMS OTP and issue JWTs',
    description:
      'Optionally accepts the telegramLinkToken from /auth/telegram to link a Telegram account ' +
      'to the verified phone number.',
  })
  async verifyOtp(
    @ZodBody(otpVerifySchema) body: OtpVerifyInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TelegramLoginResult> {
    const result = await this.authService.verifyOtp(body, this.clientIp(request));
    this.setRefreshCookie(response, result.refreshToken);
    return result;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(REFRESH_COOKIE_NAME)
  @ApiOperation({ summary: 'Rotate the refresh token and issue a new access token' })
  async refresh(
    @ZodBody(refreshTokenSchema) body: RefreshTokenInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TelegramLoginResult> {
    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    const token = body.refreshToken ?? cookies?.[REFRESH_COOKIE_NAME];
    if (!token) {
      throw new AppError(401, 'REFRESH_TOKEN_MISSING', 'A refresh token is required');
    }

    const result = await this.authService.refresh(token, this.clientIp(request));
    this.setRefreshCookie(response, result.refreshToken);
    return result;
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke the refresh token and clear the HttpOnly cookie' })
  async logout(
    @ZodBody(refreshTokenSchema) body: RefreshTokenInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ success: true }> {
    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    const token = body.refreshToken ?? cookies?.[REFRESH_COOKIE_NAME];
    if (token) {
      await this.authService.revokeRefreshToken(token);
    }
    response.clearCookie(REFRESH_COOKIE_NAME, this.cookieOptions());
    return { success: true };
  }

  @Get('me')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Current authenticated user' })
  async me(@CurrentUser() user: JwtUser): Promise<{ user: PublicUser }> {
    return { user: await this.authService.getMe(user.sub) };
  }

  private clientIp(request: Request): string {
    return request.ip || request.socket.remoteAddress || 'unknown';
  }

  private setRefreshCookie(response: Response, refreshToken: string): void {
    response.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      ...this.cookieOptions(),
      maxAge: this.authService.refreshTokenMaxAgeMs,
    });
  }

  private cookieOptions(): {
    httpOnly: true;
    sameSite: 'lax';
    secure: boolean;
    path: string;
  } {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      path: REFRESH_COOKIE_PATH,
    };
  }
}
