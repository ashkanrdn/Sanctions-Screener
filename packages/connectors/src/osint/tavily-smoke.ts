import { createTavilyClientFromEnv } from "./tavily";

async function main() {
  try {
    const client = createTavilyClientFromEnv();

    const searchResponse = await client.search({
      query: "Companies House artificial intelligence compliance screening",
      search_depth: "basic",
      topic: "general",
      max_results: 3
    });

    console.log(
      JSON.stringify(
        {
          query: searchResponse.query,
          request_id: searchResponse.request_id,
          result_count: searchResponse.results.length,
          first_result: searchResponse.results[0]
            ? {
                title: searchResponse.results[0].title,
                url: searchResponse.results[0].url,
                score: searchResponse.results[0].score
              }
            : null
        },
        null,
        2
      )
    );

    const firstUrl = searchResponse.results[0]?.url;

    if (!firstUrl) {
      return;
    }

    const extractResponse = await client.extract({
      urls: [firstUrl],
      extract_depth: "basic"
    });

    console.log(
      JSON.stringify(
        {
          extracted_url: firstUrl,
          extracted_results: extractResponse.results.length
        },
        null,
        2
      )
    );
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Tavily smoke test failed."
    );
    process.exit(1);
  }
}

void main();
