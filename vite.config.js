// `npm run dev` also starts the local AI server, so there is nothing else to run.
// The first page and the 3D game are built here. The 2D game builds itself into public/2d (see package.json).
export default {
  plugins: [{ name: 'kaypoh-brain', configureServer() { return void import('./server/brain-server.mjs') } }],
  build: { rolldownOptions: { input: ['index.html', '3d/index.html'] } },
}
