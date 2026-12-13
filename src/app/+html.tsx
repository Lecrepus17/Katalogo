import { ScrollViewStyleReset } from 'expo-router/html';
import React from 'react';

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <title>Katalogo — Catalogador Inteligente de Coleções</title>
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <meta name="application-name" content="Katalogo" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="theme-color" content="#0B0F17" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" type="image/png" sizes="192x192" href="/favicon.png" />
        <link rel="apple-touch-icon" href="/icon-512.png" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                if (typeof window === 'undefined') return;
                window.__katalogoDeferredPwaPrompt = window.__katalogoDeferredPwaPrompt || null;
                window.addEventListener('beforeinstallprompt', function (event) {
                  event.preventDefault();
                  window.__katalogoDeferredPwaPrompt = event;
                });
                window.addEventListener('appinstalled', function () {
                  window.__katalogoDeferredPwaPrompt = null;
                });
                if (
                  typeof navigator !== 'undefined' &&
                  'serviceWorker' in navigator &&
                  (window.location.protocol === 'http:' || window.location.protocol === 'https:')
                ) {
                  window.addEventListener('load', function () {
                    navigator.serviceWorker.register('/sw.js').catch(function () {});
                  });
                }
              })();
            `,
          }}
        />
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              html, body, #root {
                height: 100%;
                width: 100%;
                margin: 0;
                padding: 0;
                background-color: #0B0F17;
              }
            `,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
