import * as SDK from "azure-devops-extension-sdk";
import { createApi, type Api } from "./api.ts";

interface LocationService {
  getServiceLocation(): Promise<string>;
}

export async function connect(): Promise<Api> {
  const location = await SDK.getService<LocationService>("ms.vss-features.location-service");
  const url = await location.getServiceLocation();
  return createApi(url.endsWith("/") ? url : `${url}/`, SDK.getAccessToken);
}
