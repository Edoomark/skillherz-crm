import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import "./styles.css";

const client = new QueryClient({
  defaultOptions: {
    queries: {
      // Un errore 401/403 dal Worker non va "cachato" come se fosse valido:
      // lo stale time breve rende naturale il refetch dopo un login.
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

const el = document.getElementById("root");
if (!el) throw new Error("root non trovato");

createRoot(el).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
