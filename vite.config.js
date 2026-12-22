// `npm run dev` also starts the local AI server, so there is nothing else to run.
export default { plugins: [{ name: 'kaypoh-brain', configureServer() { return void import('./server/brain-server.mjs') } }] }
