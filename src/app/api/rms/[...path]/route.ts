import { authError, proxyRMS, requireSession } from "@/server/rms/client";

type Context = { params: Promise<{ path: string[] }> };
// The PIN of a user and a new token with a PIN (RMS lets only the administration).
const userRoutes: [RegExp, string[]][] = [[/^users\/[1-9]\d*\/pin$/, ["GET"]], [/^users\/[1-9]\d*\/credentials$/, ["POST"]]];
const taskRoutes: [RegExp, string[]][] = [[/^tasks\/types$/, ["GET"]], [/^tasks\/manual$/, ["POST"]], [/^tasks\/[1-9]\d*\/stoppers$/, ["GET"]], [/^tasks\/[1-9]\d*\/stoppers\/check$/, ["PUT"]], [/^tasks\/[1-9]\d*\/shelf_life$/, ["GET"]], [/^tasks\/[1-9]\d*\/shelf_life\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i, ["PUT"]], [/^tasks\/[1-9]\d*\/price_tags$/, ["GET", "POST"]], [/^tasks\/[1-9]\d*\/price_tags\/(printed)$/, ["PUT"]], [/^tasks\/[1-9]\d*\/price_tags\/products$/, ["GET"]], [/^tasks\/[1-9]\d*\/price_tags\/[1-9]\d*$/, ["PUT", "DELETE"]], [/^tasks\/price_tags\/product$/, ["GET", "POST"]]];
const storageGroupRoutes: [RegExp, string[]][] = [[/^storage_groups$/, ["GET", "POST"]], [/^storage_groups\/[1-9]\d*$/, ["PUT", "DELETE"]], [/^storage_groups\/products$/, ["GET", "PUT"]], [/^storage_groups\/hierarchy$/, ["GET", "PUT"]], [/^equipment_types$/, ["GET", "POST"]], [/^equipment_types\/[1-9]\d*$/, ["PUT", "DELETE"]], [/^equipment_models$/, ["GET", "POST"]], [/^equipment_models\/[1-9]\d*$/, ["PUT", "DELETE"]], [/^store_equipment$/, ["GET", "POST"]], [/^store_equipment\/stores$/, ["GET"]], [/^store_equipment\/layout$/, ["PUT"]], [/^store_equipment\/[1-9]\d*$/, ["PUT", "DELETE"]]];
const markdownRoutes: [RegExp, string[]][] = [[/^markdowns$/, ["GET", "POST"]], [/^markdowns\/product$/, ["GET"]], [/^markdowns\/reasons$/, ["GET"]], [/^markdowns\/[1-9]\d*\/(finish|withdraw|document)$/, ["PUT"]], [/^markdowns\/send$/, ["POST"]], [/^markdowns\/[1-9]\d*\/photos$/, ["POST"]], [/^markdowns\/photos\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i, ["GET"]],
  // «АРМ товароведа»: the requests of the stores for approval (RMS checks the application of the roles).
  [/^goods_requests$/, ["GET"]], [/^goods_requests\/[1-9]\d*\/(approve|reject|check|revoke|hold)$/, ["PUT"]],
  // The search by a number of any age; the personal settings of the user.
  [/^goods_requests\/search$/, ["GET"]], [/^goods_requests\/settings$/, ["PUT"]],
  // The history of a request; the stores assigned to the managers of the department (shared by the users of the application).
  [/^goods_requests\/[1-9]\d*\/history$/, ["GET"]], [/^goods_requests\/stores$/, ["GET"]], [/^goods_requests\/stores\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i, ["PUT"]],
  // «Сроки годности»: the shelf life and the rules of the products, the schemes, the settings, the store tasks.
  [/^shelf_life$/, ["GET"]], [/^shelf_life\/settings$/, ["PUT"]], [/^shelf_life\/schemes$/, ["POST"]], [/^shelf_life\/schemes\/[1-9]\d*$/, ["PUT", "DELETE"]],
  [/^shelf_life\/(groups|products)\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i, ["PUT"]], [/^shelf_life\/products$/, ["PUT"]], [/^shelf_life\/tasks$/, ["GET"]],
  // «Правила и сроки»: the reasons of the requests, the rules of their automatic approval, the discounts, the switch; how
  // the rules look at a request.
  [/^request_rules$/, ["GET"]], [/^request_rules\/(mode|discounts)$/, ["PUT"]], [/^request_rules\/(reasons|rules)$/, ["POST"]], [/^request_rules\/(reasons|rules)\/[1-9]\d*$/, ["PUT", "DELETE"]], [/^request_rules\/rules\/test$/, ["POST"]],
  [/^goods_requests\/[1-9]\d*\/rule$/, ["GET"]],
  // The return requests of the stores, read only.
  [/^goods_requests\/returns$/, ["GET"]], [/^goods_requests\/returns\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i, ["GET"]],
  // «АРМ ценообразователя»: the prices of 1C by the pricing models and the stores (RMS checks the application of the roles).
  [/^pricing\/(models|stores|prices)$/, ["GET"]], [/^pricing\/models\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/, ["PUT"]],
  [/^pricing\/prices\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\/history$/, ["GET"]]];
// Sales plans are for admins (RMS checks the role); the sales of a store are for its dashboard; the sales of all the
// stores are for «Мониторинг магазинов» (admins, RMS checks it).
const salesRoutes: [RegExp, string[]][] = [[/^sales_plans$/, ["GET"]], [/^sales_plans\/log$/, ["GET"]], [/^sales_plans\/days$/, ["GET", "PUT"]], [/^sales_plans\/generate$/, ["POST"]], [/^sales_plans\/weekdays$/, ["GET"]],[/^sales_plans\/import$/, ["POST"]], [/^sales_plans\/plan$/, ["PUT"]], [/^sales\/store$/, ["GET"]], [/^sales\/stores$/, ["GET"]], [/^sales\/stores\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\/(hours|days)$/i, ["GET"]], [/^sales\/stores\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\/card$/i, ["GET", "PUT"]], [/^sales\/rating$/, ["GET"]],
  // «АРМ УФ»: the monitoring of the stores of the franchise of the user.
  [/^franchise\/stores$/, ["GET"]], [/^franchise\/stores\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\/(hours|days|card)$/i, ["GET"]]];
// «Планы продаж» → «Мотивационные акции» (RMS checks the application of the roles) and the widget of the actions of a
// store (any signed-in user); the files are sent by their own branch below.
const motivationRoutes: [RegExp, string[]][] = [[/^motivation$/, ["GET", "POST"]], [/^motivation\/[1-9]\d*$/, ["PUT", "DELETE"]], [/^motivation\/[1-9]\d*\/results$/, ["PUT"]], [/^motivation\/products$/, ["GET"]], [/^motivation\/store$/, ["GET"]]];
const motivationFile = /^motivation\/files\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
// «Хозснабжение»: the office, the picking of the warehouse (RMS checks the applications of the roles) and the store (any
// signed-in user); the photos of the positions are sent by their own branch below.
const supplyRoutes: [RegExp, string[]][] = [[/^supplies\/(setup|schedule|store|picking)$/, ["GET"]],
  [/^supplies\/(categories|items|groups|windows)$/, ["POST"]], [/^supplies\/(categories|items|groups|windows)\/[1-9]\d*$/, ["PUT", "DELETE"]],
  [/^supplies\/(categories\/[1-9]\d*\/move|items\/[1-9]\d*\/settings|groups\/[1-9]\d*\/restore)$/, ["PUT"]],
  [/^supplies\/requests$/, ["GET", "POST"]], [/^supplies\/requests\/next$/, ["PUT"]], [/^supplies\/requests\/print$/, ["POST"]],
  [/^supplies\/requests\/[1-9]\d*$/, ["GET", "DELETE"]], [/^supplies\/requests\/[1-9]\d*\/(line|submit|back|return|extend)$/, ["PUT"]],
  [/^supplies\/store\/[1-9]\d*\/(draft|submit|edit|accept)$/, ["PUT"]],
  [/^supplies\/picking\/badge$/, ["POST"]], [/^supplies\/picking\/[1-9]\d*$/, ["GET"]], [/^supplies\/picking\/[1-9]\d*\/(ship|undo)$/, ["PUT"]], [/^supplies\/picking\/[1-9]\d*\/lines\/[1-9]\d*$/, ["PUT"]]];
// «Журналы температур»: the office (RMS checks the application of the roles) and the store (any signed-in user).
const temperatureRoutes: [RegExp, string[]][] = [[/^temperatures$/, ["GET"]], [/^temperatures\/store$/, ["GET", "POST"]], [/^temperatures\/units\/[1-9]\d*$/, ["GET"]],
  [/^temperatures\/stores\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i, ["GET"]]];
// «Заявки» of the equipment: the office and its contractors, the requests of a store, the page of a technician; «Исполнители»
// of the administration.
const equipmentRequestRoutes: [RegExp, string[]][] = [[/^equipment_requests$/, ["GET"]], [/^equipment_requests\/[1-9]\d*$/, ["GET"]], [/^equipment_requests\/[1-9]\d*\/assign$/, ["PUT"]],
  [/^equipment_requests\/contractors$/, ["POST"]], [/^equipment_requests\/contractors\/[1-9]\d*$/, ["PUT"]], [/^equipment_requests\/(store|service)$/, ["GET"]],
  [/^equipment_requests\/service\/[1-9]\d*$/, ["GET", "PUT"]], [/^equipment_requests\/service\/units\/[1-9]\d*$/, ["GET"]],
  [/^admin\/executors$/, ["GET"]], [/^admin\/executors\/people$/, ["GET", "POST"]], [/^admin\/executors\/people\/[1-9]\d*$/, ["PUT", "DELETE"]],
  [/^admin\/executors\/people\/[1-9]\d*\/badge$/, ["POST"]], [/^admin\/executors\/printed$/, ["POST"]]];
// A photo of a report; it is never changed, so the browser keeps it.
const reportPhoto = /^photo_reports\/photos\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\/content$/;
const supplyPhoto = /^supplies\/items\/[1-9]\d*\/photo$/;
// A seller of a store comes in or out (the site of the store); the favourite stores of the user («АРМ ТУ»).
const territoryRoutes: [RegExp, string[]][] = [[/^sellers\/(events|activity|check|admin)$/, ["POST"]], [/^favorite_stores$/, ["GET", "PUT"]],
  // «Графики и табели»: the shifts, the people and the timesheets of the stores.
  [/^schedules$/, ["GET"]], [/^schedules\/(shifts|timesheets)$/, ["PUT"]], [/^schedules\/(people|exports)$/, ["POST"]], [/^schedules\/people\/[1-9]\d*$/, ["PUT"]], [/^schedules\/timesheets\/[1-9]\d*\/\d{4}-\d\d-\d\d$/, ["DELETE"]],
  // The photo reports: of a store (any signed-in user) and their check by the territorial manager; the pictures have a branch
  // of their own.
  [/^photo_reports(\/(store|config))?$/, ["GET"]], [/^photo_reports\/[1-9]\d*$/, ["GET"]], [/^photo_reports\/[1-9]\d*\/(check|skip|late)$/, ["PUT"]], [/^photo_reports\/[1-9]\d*\/(photos|send)$/, ["POST"]],
  [/^photo_reports\/[1-9]\d*\/photos\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/, ["DELETE"]], [/^photo_reports\/config\/stores$/, ["PUT"]], [/^photo_reports\/config\/areas$/, ["POST"]], [/^photo_reports\/config\/areas\/[1-9]\d*$/, ["PUT", "DELETE"]],
  // A testing store sees what is hidden from the others.
  [/^stores\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\/testing$/i, ["GET"]]];
const stopperRoutes: [RegExp, string[]][] = [[/^stoppers$/, ["GET", "POST"]], [/^stoppers\/[1-9]\d*$/, ["PUT", "DELETE"]], [/^stoppers\/positions$/, ["GET", "POST"]], [/^stoppers\/positions\/(stopper|period)$/, ["PUT"]], [/^stoppers\/products$/, ["GET"]]];
const returnID = "[\\da-f]{8}(?:-[\\da-f]{4}){3}-[\\da-f]{12}";
const returnRoutes: [RegExp, string[]][] = [
  [/^return_request$/, ["GET", "POST"]],
  [new RegExp(`^return_request/${returnID}$`, "i"), ["GET", "PUT"]],
  [new RegExp(`^return_request/${returnID}/status$`, "i"), ["GET", "POST"]]
];
async function handle(request: Request, context: Context) {
  const { path } = await context.params;
  const resource = path.join("/");
  // The stores directory of the administration (admins only): the stores, one changed or several at once, the owners
  // and the regions.
  const adminStores = (resource === "admin/stores" && ["GET", "PUT"].includes(request.method)) ||
    (/^admin\/stores\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(resource) && request.method === "PUT") ||
    (resource === "admin/store_directory" && request.method === "GET") ||
    (/^admin\/(store_owners|regions)$/.test(resource) && ["GET", "POST"].includes(request.method)) ||
    (/^admin\/(store_owners|regions)\/[1-9]\d*$/.test(resource) && ["PUT", "DELETE"].includes(request.method));
  if (adminStores) {
    const error = await requireSession(request, true);
    if (error) return error;
    return proxyRMS(request, ["admin/stores", "admin/store_owners", "admin/regions"].includes(resource) ? `/${resource}/` : `/${resource}`);
  }
  // The own product hierarchy (from a file of Excel) is loaded by the administration (a load replaces it).
  if (resource === "product_categories" && request.method === "PUT") {
    const error = await requireSession(request, true);
    if (error) return error;
    return proxyRMS(request, "/product_categories", false, 60_000);
  }
  // A file of a motivation action: an upload (up to 10 MB) or its content — a picture, a PDF or an HTML page shown in a
  // sandbox without scripts (the proxy keeps only the type of RMS, so the policy is set here).
  if (resource === "motivation/files" && request.method === "POST") {
    const error = await requireSession(request);
    if (error) return error;
    return proxyRMS(request, "/motivation/files", false, 60_000);
  }
  if (motivationFile.test(resource) && request.method === "GET") {
    const error = await requireSession(request);
    if (error) return error;
    const response = await proxyRMS(request, `/${resource}`);
    if (!response.ok) return response;
    const kind = response.headers.get("Content-Type") ?? "";
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("Cache-Control", "private, max-age=86400");
    if (kind.startsWith("text/html")) response.headers.set("Content-Security-Policy", "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:");
    else if (!kind.startsWith("application/pdf")) response.headers.set("Content-Security-Policy", "default-src 'none'");
    return response;
  }
  // A photo is up to 8 MB in base64: the phone of a store may send it slowly.
  if (/^photo_reports\/[1-9]\d*\/photos$/.test(resource) && request.method === "POST") {
    const error = await requireSession(request);
    if (error) return error;
    return proxyRMS(request, `/${resource}`, false, 60_000);
  }
  // The photo of a position of «Хозснабжение»: its address has the stamp of the photo, so the browser may keep it.
  if ((supplyPhoto.test(resource) || reportPhoto.test(resource)) && request.method === "GET") {
    const error = await requireSession(request);
    if (error) return error;
    const response = await proxyRMS(request, `/${resource}${reportPhoto.test(resource) ? new URL(request.url).search : ""}`);
    if (!response.ok) return response;
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("Cache-Control", "private, max-age=2592000");
    response.headers.set("Content-Security-Policy", "default-src 'none'");
    return response;
  }
  if (returnRoutes.some(([pattern, methods]) => pattern.test(resource) && methods.includes(request.method))) {
    const error = await requireSession(request);
    if (error) return error;
    const target = `/${resource}${resource === "return_request" ? "/" : ""}${new URL(request.url).search}`;
    return resource.endsWith("/status") ? proxyRMS(request, target, false, 30_000) : proxyRMS(request, target);
  }
  if (!((/^task_types\/[1-9]\d*\/generate$/.test(resource) && request.method === "POST") || (resource === "tasks/current" && request.method === "GET") || (/^tasks\/[1-9]\d*\/(start|cancel|complete)$/.test(resource) && request.method === "POST") || (/^(users|roles|positions|task_types|task_scheduling|tasks|task_status_history)(\/[1-9]\d*)?$/.test(resource) && ["GET", "POST", "PUT", "DELETE"].includes(request.method) && (!resource.includes("/") ? ["GET","POST"].includes(request.method) : ["GET","PUT","DELETE"].includes(request.method))) || (["products","stores","product_hierarchy","product_categories"].includes(resource) && request.method === "GET") || [...userRoutes, ...taskRoutes, ...stopperRoutes, ...storageGroupRoutes, ...markdownRoutes, ...salesRoutes, ...territoryRoutes, ...motivationRoutes, ...supplyRoutes, ...temperatureRoutes,...equipmentRequestRoutes].some(([pattern, methods]) => pattern.test(resource) && methods.includes(request.method)))) return authError(404, 1, "Метод RMS не найден");
  const error = await requireSession(request);
  if (error) return error;
  return proxyRMS(request, `/${resource}${["users","roles","positions","task_types","task_scheduling","tasks","task_status_history","stoppers","storage_groups","equipment_types","equipment_models","store_equipment","markdowns","goods_requests","request_rules","shelf_life","sales_plans","franchise/stores","motivation","temperatures","equipment_requests","admin/executors","schedules","photo_reports"].includes(resource) ? "/" : ""}${new URL(request.url).search}`);
}
export const GET = handle;
export const POST = handle;

export const PUT = handle;
export const DELETE = handle;
