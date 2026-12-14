"use client";

import { ApiError } from "@metacensus/library-api";
import { getAuthHeaders } from "@/functions/getAuthHeaders";
import {
  QueryKey,
  QueryObserverOptions,
  useQuery,
} from "@tanstack/react-query";

type AllowedMethods = "GET" | "POST" | "PUT" | "DELETE";

export const fetchData = async <TBody, UResponse>(
  url: string,
  method?: AllowedMethods,
  body?: TBody
): Promise<UResponse> => {
  const headers = getAuthHeaders();
  const requestInit: RequestInit = {
    method: method || "GET",
    headers,
  };
  if (method !== "GET") requestInit.body = JSON.stringify(body);

  const response = await fetch(url, requestInit);

  if (!response.ok) throw new ApiError(requestInit.method!, url, response.status, await response.text());

  return response.json();
};

export const useFetchData = <TBody, UResponse>(
  url: string,
  queryKey: QueryKey,
  method?: AllowedMethods,
  body?: TBody,
  queryOptions?: Partial<QueryObserverOptions<UResponse>>
) => {
  return useQuery<UResponse, Error>({
    ...queryOptions,
    queryKey: [...queryKey, JSON.stringify(body)],
    queryFn: () => fetchData<TBody, UResponse>(url, method, body),
  });
};
