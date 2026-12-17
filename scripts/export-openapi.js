// Exports the Swagger document to docs/openapi.json without needing a database.
// Usage: npm run docs:openapi          (writes the file)
//        npm run docs:openapi:check    (fails if the committed file is stale)
require('reflect-metadata')

const fs = require('node:fs')
const path = require('node:path')

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL ??= 'postgresql://user:pass@localhost:5432/openapi'
process.env.JWT_SECRET ??= 'x'.repeat(32)
process.env.SYNC_CRON = ''
delete process.env.ADMIN_EMAIL
delete process.env.ADMIN_PASSWORD

const target = path.join(__dirname, '..', 'docs', 'openapi.json')
const check = process.argv.includes('--check')

async function main() {
  const { Test } = require('@nestjs/testing')
  const { SwaggerModule } = require('@nestjs/swagger')
  const { AppModule } = require('../dist/app.module')
  const { PrismaService } = require('../dist/prisma/prisma.service')
  const bootstrap = require('../dist/bootstrap/configure-app')

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .compile()
  const app = moduleRef.createNestApplication({ logger: false })
  bootstrap.configureApp(app)
  await app.init()

  const document = SwaggerModule.createDocument(app, bootstrap.buildSwaggerConfig())
  await app.close()

  const output = JSON.stringify(document, null, 2) + '\n'
  if (check) {
    const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : ''
    if (current.replace(/\r\n/g, '\n') !== output) {
      console.error('docs/openapi.json is out of date. Run: npm run docs:openapi')
      process.exit(1)
    }
    console.log('docs/openapi.json is up to date')
    return
  }
  fs.writeFileSync(target, output)
  console.log(`Wrote ${path.relative(process.cwd(), target)}`)
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error)
    process.exit(1)
  },
)
