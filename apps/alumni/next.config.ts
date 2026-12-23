import { defineAppConfig } from '../../packages/core/src/next-config';

export default defineAppConfig({ app: 'alumni', allowFeatures: ['camera'], payPage: '/pay/:id' });
