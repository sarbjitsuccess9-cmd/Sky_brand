import { listCategories } from "@/features/catalog/queries";
import { categoryDto } from "@/features/appsupport/dto";
import { OPTIONS, route } from "../_lib/http";

export { OPTIONS };
export const GET = route({ cache: "public", maxAge: 300 }, async () => ({ data: (await listCategories()).map(categoryDto) }));
