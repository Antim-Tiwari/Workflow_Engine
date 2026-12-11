import { Injectable, BadRequestException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';
import { WorkflowSteps } from '../models/workflow-step-model';
import { WorkFlowStepsType } from 'src/constant';
import { HttpStepError } from '../errors/http-step.error';
import { NetworkStepError } from '../errors/network-step.error';

export interface StepExecutionContext {
  executionId: number;
  stepExecutionId: number;
  inputData?: Record<string, unknown>;
}

export type FunctionStepHandler = (
  params: Record<string, unknown>,
  context: StepExecutionContext | undefined,
) => Promise<Record<string, unknown>> | Record<string, unknown>;

@Injectable()
export class StepExecutorService {
  private readonly functionHandlers = new Map<string, FunctionStepHandler>();
  private smtpTransporter: Transporter<SMTPTransport.SentMessageInfo> | null =
    null;

  constructor(@Optional() private readonly configService?: ConfigService) {
    this.registerDefaultHandlers();
  }

  registerHandler(name: string, handler: FunctionStepHandler): void {
    this.functionHandlers.set(name, handler);
  }

  private registerDefaultHandlers(): void {
    this.functionHandlers.set('echo', (params, context) => ({
      success: true,
      params,
      inputData: context?.inputData ?? null,
    }));

    this.functionHandlers.set('transform', (params) => {
      const mapping =
        params.mapping && typeof params.mapping === 'object'
          ? (params.mapping as Record<string, unknown>)
          : {};
      return {
        success: true,
        ...mapping,
      };
    });

    this.functionHandlers.set('math', (params) => {
      const operation =
        typeof params.operation === 'string'
          ? params.operation.trim().toLowerCase()
          : 'add';
      const values = Array.isArray(params.values)
        ? params.values.map((v) => Number(v))
        : [Number(params.a), Number(params.b)];

      if (values.some((n) => Number.isNaN(n))) {
        throw new BadRequestException(
          'math handler requires valid numeric a/b or values[]',
        );
      }

      let result: number;
      switch (operation) {
        case 'add':
        case 'sum':
          result = values.reduce((acc, n) => acc + n, 0);
          break;
        case 'subtract':
          result = values[0] - values[1];
          break;
        case 'multiply':
          result = values.reduce((acc, n) => acc * n, 1);
          break;
        case 'divide':
          if (values[1] === 0) {
            throw new BadRequestException('math divide by zero');
          }
          result = values[0] / values[1];
          break;
        case 'round':
          result = Math.round(values[0]);
          break;
        default:
          throw new BadRequestException(
            `Unsupported math operation: ${operation}`,
          );
      }

      return { success: true, operation, result };
    });

    this.functionHandlers.set('formatDate', (params) => {
      const base =
        params.date !== undefined && params.date !== null && params.date !== ''
          ? new Date(String(params.date))
          : new Date();
      if (Number.isNaN(base.getTime())) {
        throw new BadRequestException('formatDate received an invalid date');
      }
      const offsetDays = Number(params.offsetDays ?? 0);
      const offsetMs = Number(params.offsetMs ?? 0);
      const target = new Date(
        base.getTime() +
          (Number.isNaN(offsetDays) ? 0 : offsetDays * 86400000) +
          (Number.isNaN(offsetMs) ? 0 : offsetMs),
      );
      return {
        success: true,
        iso: target.toISOString(),
        unix: Math.floor(target.getTime() / 1000),
        date: target.toISOString().slice(0, 10),
        locale: target.toLocaleString(),
      };
    });

    this.functionHandlers.set('generateId', (params) => {
      const uuid = randomUUID();
      const prefix =
        typeof params.prefix === 'string' && params.prefix.trim()
          ? `${params.prefix.trim()}_`
          : '';
      return {
        success: true,
        id: `${prefix}${uuid}`,
        uuid,
      };
    });

    this.functionHandlers.set('hash', (params) => {
      const value = params.value;
      if (value === undefined || value === null) {
        throw new BadRequestException('hash handler requires params.value');
      }
      const algorithm =
        typeof params.algorithm === 'string' && params.algorithm.trim()
          ? params.algorithm.trim().toLowerCase()
          : 'sha256';
      const input = typeof value === 'string' ? value : JSON.stringify(value);
      const secret =
        typeof params.secret === 'string' && params.secret.length > 0
          ? params.secret
          : undefined;
      const digest = secret
        ? createHmac(algorithm, secret).update(input).digest('hex')
        : createHash(algorithm).update(input).digest('hex');

      return {
        success: true,
        algorithm,
        hmac: Boolean(secret),
        hash: digest,
      };
    });

    this.functionHandlers.set('text', (params) => {
      const operation =
        typeof params.operation === 'string'
          ? params.operation.trim().toLowerCase()
          : 'trim';
      const input = String(params.value ?? '');
      let result: unknown;

      switch (operation) {
        case 'uppercase':
          result = input.toUpperCase();
          break;
        case 'lowercase':
          result = input.toLowerCase();
          break;
        case 'trim':
          result = input.trim();
          break;
        case 'split':
          result = input.split(String(params.separator ?? ','));
          break;
        case 'replace':
          result = input.replaceAll(
            String(params.search ?? ''),
            String(params.replaceWith ?? ''),
          );
          break;
        case 'slice':
          result = input.slice(
            Number(params.start ?? 0),
            params.end !== undefined ? Number(params.end) : undefined,
          );
          break;
        default:
          throw new BadRequestException(
            `Unsupported text operation: ${operation}`,
          );
      }

      return { success: true, operation, result };
    });
  }

  async execute(
    step: WorkflowSteps,
    context?: StepExecutionContext,
  ): Promise<Record<string, unknown>> {
    const idempotencyKey = context
      ? `workflow-execution-${context.executionId}-step-${context.stepExecutionId}`
      : undefined;

    const resolvedConfig = step.config
      ? this.interpolateObject(step.config, context?.inputData ?? {})
      : null;

    switch (step.type) {
      case WorkFlowStepsType.EMAIL:
        return this.executeEmail(resolvedConfig, idempotencyKey);

      case WorkFlowStepsType.HTTP:
        return this.executeHTTP(resolvedConfig, idempotencyKey);

      case WorkFlowStepsType.FUNCTION:
        return this.executeFunction(resolvedConfig, context);

      case WorkFlowStepsType.DELAY:
        return this.executeDelay(resolvedConfig);

      case WorkFlowStepsType.DISCORD:
        return this.executeDiscord(resolvedConfig);

      case WorkFlowStepsType.CONDITION:
        return this.executeCondition(resolvedConfig);

      default:
        throw new BadRequestException(
          `Unsupported step type: ${String(step.type)}`,
        );
    }
  }

  private resolvePath(source: Record<string, unknown>, path: string): unknown {
    return path.split('.').reduce<unknown>((acc, key) => {
      if (acc !== null && typeof acc === 'object' && key in acc) {
        return (acc as Record<string, unknown>)[key];
      }
      return undefined;
    }, source);
  }

  private interpolateValue(
    value: unknown,
    inputData: Record<string, unknown>,
  ): unknown {
    if (typeof value === 'string') {
      const exactMatch = value.match(/^\{\{\s*([^}]+)\s*\}\}$/);
      if (exactMatch) {
        const resolved = this.resolvePath(inputData, exactMatch[1].trim());
        return resolved !== undefined ? resolved : value;
      }
      return value.replace(/\{\{\s*([^}]+)\s*\}\}/g, (match, expr: string) => {
        const resolved = this.resolvePath(inputData, expr.trim());
        if (resolved === undefined) {
          return match;
        }
        if (
          typeof resolved === 'string' ||
          typeof resolved === 'number' ||
          typeof resolved === 'boolean'
        ) {
          return String(resolved);
        }
        return JSON.stringify(resolved);
      });
    }

    if (Array.isArray(value)) {
      return value.map((item) => this.interpolateValue(item, inputData));
    }

    if (value !== null && typeof value === 'object') {
      return this.interpolateObject(
        value as Record<string, unknown>,
        inputData,
      );
    }

    return value;
  }

  private interpolateObject(
    obj: Record<string, unknown>,
    inputData: Record<string, unknown>,
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      result[k] = this.interpolateValue(v, inputData);
    }
    return result;
  }

  private async executeFunction(
    config: Record<string, unknown> | null,
    context?: StepExecutionContext,
  ): Promise<Record<string, unknown>> {
    if (!config) {
      throw new BadRequestException('Function step configuration is missing');
    }

    const handlerName = config.handler;
    if (typeof handlerName !== 'string' || !handlerName.trim()) {
      throw new BadRequestException('Function step requires a valid handler');
    }

    const handler = this.functionHandlers.get(handlerName);
    if (!handler) {
      throw new BadRequestException(`Unknown function handler: ${handlerName}`);
    }

    const params =
      config.params && typeof config.params === 'object'
        ? (config.params as Record<string, unknown>)
        : {};

    return handler(params, context);
  }

  private executeDelay(
    config: Record<string, unknown> | null,
  ): Record<string, unknown> {
    const delayMs = Number(config?.delayMs ?? 0);
    if (Number.isNaN(delayMs) || delayMs < 0) {
      throw new BadRequestException(
        'DELAY step requires a non-negative delayMs',
      );
    }
    return {
      success: true,
      delayed: true,
      delayMs,
    };
  }

  private getConfigValue(key: string): string | undefined {
    const value = this.configService?.get<string>(key) ?? process.env[key];
    return typeof value === 'string'
      ? value
      : value !== undefined
        ? String(value)
        : undefined;
  }

  private getSmtpTransporter(): Transporter<SMTPTransport.SentMessageInfo> {
    if (this.smtpTransporter) {
      return this.smtpTransporter;
    }

    const host = this.getConfigValue('SMTP_HOST')?.trim();
    if (!host) {
      throw new BadRequestException(
        'SMTP_HOST is not configured for email step execution',
      );
    }

    const portRaw = this.getConfigValue('SMTP_PORT');
    const port = portRaw ? Number(portRaw) : 587;
    if (Number.isNaN(port) || port <= 0) {
      throw new BadRequestException(`Invalid SMTP_PORT value: ${portRaw}`);
    }

    const secureRaw = this.getConfigValue('SMTP_SECURE');
    const secure =
      secureRaw !== undefined
        ? secureRaw.toLowerCase() === 'true'
        : port === 465;

    const user = this.getConfigValue('SMTP_USER')?.trim();
    const pass = this.getConfigValue('SMTP_PASS');

    this.smtpTransporter = nodemailer.createTransport({
      host,
      port,
      secure,
      ...(user && pass ? { auth: { user, pass } } : {}),
    });

    return this.smtpTransporter;
  }

  private isTransientSmtpError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const err = error as { code?: string; responseCode?: number };
    const transientCodes = new Set([
      'ECONNREFUSED',
      'ECONNRESET',
      'ETIMEDOUT',
      'ESOCKET',
      'ENOTFOUND',
      'EHOSTUNREACH',
      'EPIPE',
    ]);
    if (err.code && transientCodes.has(err.code)) {
      return true;
    }
    return (
      typeof err.responseCode === 'number' &&
      err.responseCode >= 400 &&
      err.responseCode < 500
    );
  }

  private async executeEmail(
    config: Record<string, unknown> | null,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    if (!config) {
      throw new BadRequestException('Email step configuration is missing');
    }

    const to = config.to;
    const subject = config.subject;

    const hasValidRecipient =
      (typeof to === 'string' && to.trim().length > 0) ||
      (Array.isArray(to) &&
        to.length > 0 &&
        to.every((item) => typeof item === 'string' && item.trim().length > 0));

    if (!hasValidRecipient || typeof subject !== 'string' || !subject.trim()) {
      throw new BadRequestException(
        'Email step requires a valid recipient and subject',
      );
    }

    const from =
      this.getConfigValue('SMTP_USER')?.trim() || 'noreply@localhost';

    const text =
      typeof config.text === 'string' && config.text.trim()
        ? config.text
        : subject;

    const transporter = this.getSmtpTransporter();

    try {
      const info = await transporter.sendMail({
        from,
        to,
        subject,
        text,
        ...(idempotencyKey
          ? { headers: { 'X-Idempotency-Key': idempotencyKey } }
          : {}),
      });

      console.log(
        `📧 Sent email via SMTP to ${Array.isArray(to) ? to.join(', ') : to}: ${subject} (messageId: ${info.messageId})${idempotencyKey ? ` [Idempotency-Key: ${idempotencyKey}]` : ''}`,
      );

      return {
        success: true,
        message: 'Email sent successfully via SMTP',
        from,
        to,
        subject,
        messageId: info.messageId,
        accepted: info.accepted,
        rejected: info.rejected,
        idempotencyKey,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      if (this.isTransientSmtpError(error)) {
        throw new NetworkStepError(`SMTP email failed: ${message}`);
      }
      throw new Error(`SMTP email failed: ${message}`);
    }
  }

  private async executeHTTP(
    config: Record<string, unknown> | null,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    console.log('Value of config', config);
    if (!config) {
      throw new BadRequestException('HTTP step configuration is missing');
    }

    const url = config.url;
    const method = config.method ?? 'GET';

    if (typeof url !== 'string' || typeof method !== 'string') {
      throw new BadRequestException('HTTP step requires valid url and method');
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(url);
    } catch {
      throw new BadRequestException('Invalid HTTP step URL');
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      throw new BadRequestException('Only HTTP and HTTPS URLs are supported.');
    }

    const headers: Record<string, string> = {};
    if (config.headers && typeof config.headers === 'object') {
      Object.assign(headers, config.headers);
    }
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }

    const upperMethod = method.toUpperCase();
    let body: string | undefined;
    if (config.body !== undefined && !['GET', 'HEAD'].includes(upperMethod)) {
      if (typeof config.body === 'string') {
        body = config.body;
      } else {
        body = JSON.stringify(config.body);
        if (!headers['Content-Type'] && !headers['content-type']) {
          headers['Content-Type'] = 'application/json';
        }
      }
    }

    let response: Response;
    try {
      response = await fetch(parsedUrl, {
        method: upperMethod,
        headers,
        body,
        signal: AbortSignal.timeout(10000),
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);

      throw new NetworkStepError(`HTTP request failed: ${message}`);
    }

    const responseBody = await response.text();

    if (!response.ok) {
      throw new HttpStepError(
        `HTTP step failed with response status ${response.status}`,
        response.status,
      );
    }

    let parsedData: unknown = null;
    if (responseBody) {
      try {
        parsedData = JSON.parse(responseBody);
      } catch {
        parsedData = null;
      }
    }

    console.log(
      `HTTP step succeeded: ${method.toUpperCase()} ${url}${idempotencyKey ? ` [Idempotency-Key: ${idempotencyKey}]` : ''}`,
    );

    return {
      success: true,
      statusCode: response.status,
      body: responseBody.slice(0, 5000),
      ...(parsedData !== null ? { data: parsedData } : {}),
      message: 'HTTP step completed successfully.',
    };
  }

  private async executeDiscord(
    config: Record<string, unknown> | null,
  ): Promise<Record<string, unknown>> {
    if (!config) {
      throw new BadRequestException('Discord step configuration is missing');
    }

    const rawWebhookUrl =
      typeof config.webhookUrl === 'string' && config.webhookUrl.trim()
        ? config.webhookUrl.trim()
        : this.getConfigValue('DISCORD_WEBHOOK_URL')?.trim();

    if (!rawWebhookUrl) {
      throw new BadRequestException(
        'Discord step requires webhookUrl or DISCORD_WEBHOOK_URL',
      );
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawWebhookUrl);
    } catch {
      throw new BadRequestException('Invalid Discord webhookUrl');
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      throw new BadRequestException(
        'Discord webhookUrl must use HTTP or HTTPS',
      );
    }

    const rawContent = config.content ?? config.message;
    const content =
      typeof rawContent === 'string'
        ? rawContent.trim()
        : rawContent !== undefined && rawContent !== null
          ? JSON.stringify(rawContent)
          : '';
    const embeds = Array.isArray(config.embeds) ? config.embeds : undefined;

    if (!content && (!embeds || embeds.length === 0)) {
      throw new BadRequestException(
        'Discord step requires non-empty content/message or embeds',
      );
    }

    const payload: Record<string, unknown> = {};
    if (content) {
      payload.content = content.slice(0, 2000);
    }
    if (typeof config.username === 'string' && config.username.trim()) {
      payload.username = config.username.trim();
    }
    const avatarUrl = config.avatarUrl ?? config.avatar_url;
    if (typeof avatarUrl === 'string' && avatarUrl.trim()) {
      payload.avatar_url = avatarUrl.trim();
    }
    if (embeds && embeds.length > 0) {
      payload.embeds = embeds;
    }

    let response: Response;
    try {
      response = await fetch(parsedUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      throw new NetworkStepError(`Discord webhook request failed: ${message}`);
    }

    const responseText = await response.text();
    if (!response.ok) {
      throw new HttpStepError(
        `Discord webhook failed with status ${response.status}: ${responseText.slice(0, 300)}`,
        response.status,
      );
    }

    let parsedBody: unknown = null;
    if (responseText) {
      try {
        parsedBody = JSON.parse(responseText);
      } catch {
        parsedBody = responseText.slice(0, 1000);
      }
    }

    return {
      success: true,
      statusCode: response.status,
      message: 'Discord message sent successfully.',
      response: parsedBody,
    };
  }

  private evaluateCondition(
    left: unknown,
    operator: string,
    right: unknown,
  ): boolean {
    switch (operator) {
      case 'eq':
        return left === right || String(left) === String(right);
      case 'neq':
        return left !== right && String(left) !== String(right);
      case 'gt':
        return Number(left) > Number(right);
      case 'gte':
        return Number(left) >= Number(right);
      case 'lt':
        return Number(left) < Number(right);
      case 'lte':
        return Number(left) <= Number(right);
      case 'truthy':
        return Boolean(left);
      case 'contains':
        return String(left ?? '').includes(String(right ?? ''));
      default:
        throw new BadRequestException(
          `Unsupported condition operator: ${String(operator)}`,
        );
    }
  }

  private executeCondition(
    config: Record<string, unknown> | null,
  ): Record<string, unknown> {
    if (!config) {
      throw new BadRequestException('Condition step configuration is missing');
    }

    const operator =
      typeof config.operator === 'string' && config.operator.trim()
        ? config.operator.trim()
        : 'truthy';
    const left = config.left;
    const right = config.right;
    const matched = this.evaluateCondition(left, operator, right);

    return {
      success: true,
      matched,
      left,
      operator,
      right,
    };
  }
}
