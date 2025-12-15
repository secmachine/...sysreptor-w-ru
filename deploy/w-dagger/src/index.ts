import { dag, object, func } from '@dagger.io/dagger'
import type { Container, Directory, Secret, Service, Platform } from '@dagger.io/dagger'
import {
  typedConfigSchema,
  zBuildConfigPlatformDefaults,
  buildConfigMultiliners,
} from './config-shema-and-defaults'

@object()
export class SysreptoruWDagger {

  @func()
  async sruContainer (
    platform: Platform = zBuildConfigPlatformDefaults.platforms[0] as unknown as Platform,
  ): Promise<Container> {
    // const src = dag
    //   .currentModule().source().directory('/')

    const ctnr = await sruContainer_(platform)
    return ctnr
  }

  @func()
  postgresService(
    user: string = 'reportcreator',
    password: string = 'reportcreator',
    db: string = 'reportcreator',
  ): Service {
    return dag
      .container()
      .from('postgres:14')
      .withEnvVariable('POSTGRES_USER', user)
      .withEnvVariable('POSTGRES_PASSWORD', password)
      .withEnvVariable('POSTGRES_DB', db)
      .withEnvVariable('PGDATA', '/data')
      .withExposedPort(5432)
      .asService()
  }

  @func()
  redisService(
    password: string = 'reportcreator',
  ): Service {
    return dag
      .container()
      .from('redis:8.0-alpine')
      .withEnvVariable('REDIS_PASSWORD', password)
      .withExec(['sh', '-c', 'exec redis-server --requirepass $${REDIS_PASSWORD:-}'])
      .withExposedPort(6379)
      .asService()
  }

  @func()
  instance(
    image: string = 'syslifters/sysreptor:latest',
    postgresUser: string = 'reportcreator',
    postgresPassword: string = 'reportcreator',
    postgresDb: string = 'reportcreator',
    redisPassword: string = 'reportcreator',
    redisIndex: number = 0,
  ): Service {
    const db = this.postgresService(postgresUser, postgresPassword, postgresDb)
    const redis = this.redisService(redisPassword)

    return dag
      .container()
      .from(image)
      .withServiceBinding('db', db)
      .withServiceBinding('redis', redis)
      .withEnvVariable('DATABASE_HOST', 'db')
      .withEnvVariable('DATABASE_PORT', '5432')
      .withEnvVariable('DATABASE_NAME', postgresDb)
      .withEnvVariable('DATABASE_USER', postgresUser)
      .withEnvVariable('DATABASE_PASSWORD', postgresPassword)
      .withEnvVariable('REDIS_URL', `redis://:${redisPassword}@redis:6379/${redisIndex}`)
      .withExposedPort(8000)
      .asService()
  }

  @func()
  async sruContainerwExportImage (
    platforms: Platform[] = zBuildConfigPlatformDefaults.platforms as unknown as Platform[],
    name: string = zBuildConfigPlatformDefaults.imageName,
  ): Promise<void> {
    const ctnr = await this.sruContainer(platforms[0])
    return ctnr.exportImage(
      name, {
        platforms
    })
  }
}

async function sruContainer_(
  platform: Platform,
  image: string = 'syslifters/sysreptor:latest',
): Promise<Container> {
  return dag
    .container({ platform })
    .from(image)
    .withExposedPort(8000)
}
