import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    // Off on purpose: scroll restoration writes to sessionStorage, and zero-retention mode promises no browser storage.
    scrollRestoration: false,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
