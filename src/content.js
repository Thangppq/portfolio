// The starting content. Everyday changes are made on the website itself: open the
// computer, then Start > Owner login. Once something has been published there, the
// published copy is what visitors see and later edits to this file do not show.
// This copy stays as the backup for when the server cannot be reached.
// Empty contact values are omitted rather than becoming broken links.
export const portfolio = {
  name: 'Minh Thang Nguyen',
  about: [
    'An evolving collection of software projects, experiments, and things I’m learning along the way.',
    'I wanted this portfolio to feel like a discovery. So I started with a retro computer, built a forest around it, and made the scene respond to you. This is where that exploration begins.',
  ],
  interests: ['Software development', 'Interactive experiences', 'Creative exploration'],
  email: 'minhthangnguyen127@gmail.com',
  github: 'https://github.com/Thangppq',
  linkedin: '',
  resume: '/resume.pdf',
  projects: [
    {
      title: 'LOI.HAVEN',
      category: 'E-COMMERCE PLATFORM',
      year: '2026',
      description: 'A live online clothing store, built and run end to end: storefront, customer accounts, Stripe checkout, and an admin dashboard for the business behind it.',
      image: '/projects/loi-haven.webp',
      imageAlt: 'The LOI.HAVEN homepage: a torn black flag with a red emblem and a Shop button',
      tags: ['React', 'Vite', 'Firebase', 'Stripe', 'Cloudflare Workers'],
      notes: 'Customers sign in with Firebase Authentication; Firestore holds accounts, carts, order history, and loyalty rewards. Stripe Checkout takes payment, and a verified webhook on Cloudflare Workers creates the order, updates inventory, and records the sale. A responsive admin dashboard handles CRUD for products, inventory, pricing, and media, and combines website sales with manually entered outside sales without double counting.',
      url: 'https://loihaven.com',
      source: '',
    },
    {
      title: 'EatUp',
      category: 'RESTAURANT DISCOVERY APP',
      year: '2025–2026',
      description: 'A team-built web app for finding nearby restaurants and browsing their menus on a map.',
      image: '',
      imageAlt: '',
      tags: ['React', 'Vite', 'MongoDB', 'Apple MapKit', 'Vercel'],
      notes: 'Restaurant and menu data is collected with web scraping and APIs, processed on the backend, and stored in MongoDB. Apple Maps (MapKit) shows restaurant locations and supports location-based discovery. Deployed on Vercel, with Git/GitHub for team collaboration.',
      url: '',
      source: '',
    },
    {
      title: 'A portfolio, found.',
      category: 'INTERACTIVE EXPERIENCE',
      year: '2026',
      description: 'An abandoned computer. A living forest. A small invitation to explore what’s on the other side of the screen.',
      image: '/scene/project-forest.webp',
      imageAlt: 'The weathered retro computer surrounded by ferns and forest grass',
      tags: ['Blender', 'WebGL', 'JavaScript'],
      notes: 'The computer and jungle were modeled in Blender. Matching color, depth, and interaction masks bring the scene into the browser while retaining the rendered lighting. Pointer movement creates gentle depth parallax; the computer opens this accessible portfolio interface.',
      url: 'https://minh-thang-nguyen.pages.dev',
      source: 'https://github.com/Thangppq/portfolio',
    },
  ],
};
