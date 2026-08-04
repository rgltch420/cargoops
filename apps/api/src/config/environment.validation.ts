import * as Joi from 'joi';

export const environmentValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),

  APP_NAME: Joi.string()
    .trim()
    .min(1)
    .default('Logintec CargoOps'),

  API_PORT: Joi.number()
    .port()
    .default(3100),

  TZ: Joi.string()
    .trim()
    .default('America/Bogota'),

  DRY_RUN: Joi.boolean()
    .truthy('true')
    .falsy('false')
    .default(true),

  DATABASE_URL: Joi.string()
    .uri({
      scheme: ['postgresql', 'postgres'],
    })
    .required(),

  REDIS_URL: Joi.string()
    .uri({
      scheme: ['redis', 'rediss'],
    })
    .required(),

  SYSTEM_USER_NAME: Joi.string()
    .trim()
    .min(1)
    .default('BOT OPERATIVO LOGINTEC'),

  SYSTEM_USER_EMAIL: Joi.string()
    .trim()
    .lowercase()
    .email()
    .default('bot-operativo@logintec.co'),

  BITRIX_BASE_URL: Joi.string()
    .uri()
    .allow('')
    .optional(),

  BITRIX_WEBHOOK_URL: Joi.string()
    .uri()
    .allow('')
    .optional(),

  BITRIX_BOT_USER_ID: Joi.number()
    .integer()
    .positive()
    .allow('')
    .optional(),
}).unknown(true);
