import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));

export default {
  plugins: {
    // Sozlama yo'li aniq ko'rsatilgan — server qaysi papkadan ishga tushirilsa ham topiladi
    tailwindcss: { config: path.join(dir, 'tailwind.config.ts') },
    autoprefixer: {},
  },
};
