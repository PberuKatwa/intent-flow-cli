import path from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import { logger } from './utils/logger';
import { loadIntentsFromFile } from './services/intent/intent.loader'
import CliClient from "./services/cli.client"

function startCli():void{
  try{
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = dirname(__filename);
    const defaultPath = path.join(__dirname,"files","intent.json")
    const cliName:string = `Intent Flow`;

    const intent = loadIntentsFromFile(defaultPath);
    const client = new CliClient(cliName, intent);

    return client.start()

  }catch(error:unknown){

    logger.error(`Error in starting cli`,{
      errorMessage:error instanceof Error ? error.message : String(error),
      errorStack:error instanceof Error ? error.stack : undefined
    })
  }
}

startCli()
