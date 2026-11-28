import { Logger } from '@nestjs/common';
import AppDataSource from './config/database.config';
import { seedCatalog } from './seeds/catalog.seed';
import { seedVerticalSlice } from './seeds/vertical-slice.seed';

async function seed() {
  const logger = new Logger('Seed');
  logger.log('Starting seed execution...');

  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }
    const catalogResult = await seedCatalog(AppDataSource);
    logger.log(
      `Catalog seeded: ${catalogResult.categoriesSeeded} categories, ${catalogResult.policiesSeeded} policy versions.`,
    );
    const sliceResult = await seedVerticalSlice(AppDataSource);
    logger.log(
      `Vertical slice seeded: ${sliceResult.customersSeeded} customers, ${sliceResult.partnersSeeded} partners, ${sliceResult.listingsSeeded} listings, ${sliceResult.enrollmentsSeeded} enrollments, ${sliceResult.areasSeeded} service areas.`,
    );
    logger.log('Seed completed successfully.');
  } catch (error) {
    logger.error('Error running seeds', error);
    process.exit(1);
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

seed();
