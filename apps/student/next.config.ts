import { defineAppConfig } from '../../packages/core/src/next-config';

export default defineAppConfig({
  app: 'student',
  payPage: '/pay/:id',
  external: ['pdfkit', 'fontkit'],
  // Printing a CV needs its fonts.
  files: { '/api/cv/**': ['./src/lib/cv/fonts/*.ttf'], '/api/referrals': ['./src/lib/cv/fonts/*.ttf'] },
});
