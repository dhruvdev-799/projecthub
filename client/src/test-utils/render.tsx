import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

/** Shows the current location so tests can assert on navigation. */
function LocationDisplay() {
  const location = useLocation();
  return (
    <div data-testid="location">{`${location.pathname}${location.search}`}</div>
  );
}

export const renderWithProviders = (
  ui: React.ReactElement,
  { route = '/', path = '*' }: { route?: string; path?: string } = {}
) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    logger: { log: () => {}, warn: () => {}, error: () => {} },
  });
  return {
    queryClient,
    ...render(
      <MantineProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={[route]}>
            <Routes>
              <Route path={path} element={ui} />
            </Routes>
            <LocationDisplay />
          </MemoryRouter>
        </QueryClientProvider>
      </MantineProvider>
    ),
  };
};

/**
 * File inputs behind Mantine's FileButton are hidden from the accessibility
 * tree on purpose (the visible button opens them), so they cannot be found
 * by role or label; tests reach them directly.
 */
export const getHiddenFileInput = () =>
  // eslint-disable-next-line testing-library/no-node-access
  document.querySelector('input[type="file"]') as HTMLInputElement;
