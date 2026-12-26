import { createApp } from './app';

const { app, config } = createApp();

app.listen(config.port, () => {
  console.log(
    `[server] Community Requests API listening on http://localhost:${config.port} (env=${config.nodeEnv}, devAuth=${config.devAuthEnabled})`
  );
});
