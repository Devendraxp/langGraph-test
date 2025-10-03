import { ChatGroq } from "@langchain/groq";
import { MessagesAnnotation, StateGraph } from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import readline from "readline/promises";
import { TavilySearch } from "@langchain/tavily";
import { MemorySaver } from "@langchain/langgraph";
import { threadId } from "worker_threads";

const checkpointer = new MemorySaver();

const tool = new TavilySearch({
  maxResults: 5,
  topic: "general",
});

const tools = [tool];
const toolNode = new ToolNode(tools);

/**
 * 1. Define the node function
 * 2. Build the graph
 * 3. Compile and invoke the graph
 */



const llm = new ChatGroq({
  model: "openai/gpt-oss-120b",
  temperature: 0,
  maxRetries: 2,
}).bindTools(tools);




async function callModel(state) {
  console.log("Calling LLM........")
  const response = await llm.invoke(state.messages);

  return {messages : [response]};
}

function shouldContinue(state){
  if(state.messages[state.messages.length - 1].tool_calls.length){
    return "tools";
  }
  return "__ent__";
}


/*
    Build the graph
  */
const workflow = new StateGraph(MessagesAnnotation)
  .addNode("agent", callModel)
  .addNode("tools", toolNode)
  .addEdge("__start__", "agent")
  .addEdge("tools", "agent")
  .addConditionalEdges("agent", shouldContinue);

/*
 * compile the graph
 */

const app = workflow.compile({checkpointer});

async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  while (true) {
    let question = await rl.question("You : ");
    if (question == "/bye") break;

    const finalState = await app.invoke({
      messages: [
        {
          role: "user",
          content: question,
        },
      ],
    }, {configurable : {thread_id : '1'}});
    const lastMessage = finalState.messages[finalState.messages.length - 1];
    console.log(`AI : `,lastMessage.content);
  }

  rl.close();
}

main();
