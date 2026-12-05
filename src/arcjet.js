import arcjet,{detectBot,shield,slidingWindow} from "@arcjet/node";
import { config } from 'dotenv';
config({ path: ['.env.local', '.env', 'src/.env'], quiet: true });

const arcjetKey=process.env.ARCJET_KEY;
const arcJetMode=process.env.ARCJET_ENV === 'DRY_RUN' ?'DRY_RUN' :'LIVE'

if(!arcjetKey){
    throw new Error("Missing environment configuration for arcjet");
}

export const httpArcjet= arcjetKey?
    arcjet({
    key:arcjetKey,
        rules:[
            shield({mode:arcJetMode}),
            // detectBot({mode:arcJetMode,allow:['CATEGORY:SEARCH_ENGINE','CATEGORY:PREVIEW']}),
            slidingWindow({mode:arcJetMode,interval:'10s',max:50})

        ]

    }):null;

export const wsArcjet = arcjetKey?
    arcjet({
        key:arcjetKey,
        rules:[
            shield({mode:arcJetMode}),
            // detectBot({mode:arcJetMode,allow:['CATEGORY:SEARCH_ENGINE','CATEGORY:PREVIEW']}),
            slidingWindow({mode:arcJetMode,interval:'2s',max:5})

        ]
    }):null;

export function securityMiddleware(){
    return async(req,res,next)=>{
        if(!httpArcjet) return next();

        try{
            const decision=await httpArcjet.protect(req);

            if(decision.isDenied()){
                if(decision.reason.isRateLimit()){
                    return res.status(429).json({error:'Too many requests'});
                }
                return res.status(403).json({error:'Forbidden'});
            }
        }catch (e) {
            console.error('Arcjet middleware error',e);
            return res.status(503).json({error:'Service unavailable'});
        }

        next();
    }
}


