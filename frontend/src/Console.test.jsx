import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect, beforeEach } from 'vitest';
import App from './Console.jsx';
vi.mock('./RouteMap.jsx',()=>({default:()=> <div>Route map</div>}));
const demo={mode:'demo',route:['KSFO','KLAX'],generated_at:'2026-11-30T12:00:00Z',distance_nm:300,corridor_nm:50,route_geometry:[],warnings:[],waypoints:[{icao:'KSFO',category:'Clear'},{icao:'KLAX',category:'Unknown'}],products:{METAR:{status:'available'},TAF:{status:'unavailable'}},reports:[{id:'one',product:'METAR',station:'KSFO',category:'Clear',reasons:['Normal'],raw:'KSFO RAW REPORT',freshness:'fresh',source:'Fixture'}]};
beforeEach(()=>{vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>demo}));});
test('demo is labeled and evidence can be opened',async()=>{
 render(<App/>); await userEvent.click(screen.getByRole('button',{name:/load demo/i}));
 expect(await screen.findByText('DEMO DATA')).toBeInTheDocument();
 await userEvent.click(screen.getByRole('button',{name:/METAR KSFO/i}));
 expect(screen.getByText('KSFO RAW REPORT')).toBeInTheDocument();
 expect(screen.getByText('unavailable')).toBeInTheDocument();
});
test('route and product selection determine the request',async()=>{
 render(<App/>); await userEvent.clear(screen.getByLabelText('Route airports')); await userEvent.type(screen.getByLabelText('Route airports'),'KJFK KBOS');
 await userEvent.click(screen.getByLabelText('TAF')); await userEvent.click(screen.getByRole('button',{name:/build briefing/i}));
 await waitFor(()=>expect(fetch).toHaveBeenCalled());
 const body=JSON.parse(fetch.mock.calls[0][1].body); expect(body.route).toEqual(['KJFK','KBOS']); expect(body.products).not.toContain('TAF');
});
test('NOTAM text stays searchable and source labeled',async()=>{
 render(<App/>); await userEvent.type(screen.getByLabelText('Paste NOTAM text'),'RUNWAY CLOSED');
 await userEvent.type(screen.getByLabelText('Search NOTAMs'),'CLOSED');
 expect(screen.getByText('User supplied · not validated')).toBeInTheDocument();
 expect(screen.getByText('CLOSED',{selector:'mark'})).toBeInTheDocument();
});
test('source errors are visible',async()=>{
 fetch.mockResolvedValue({ok:false,json:async()=>({detail:'Could not resolve airport'})});
 render(<App/>); await userEvent.click(screen.getByRole('button',{name:/build briefing/i}));
 expect(await screen.findByRole('alert')).toHaveTextContent('Could not resolve airport');
});

test('demo uses the offline endpoint even when live lookup fails', async()=>{
 fetch.mockImplementation((url)=>Promise.resolve(url==='/api/demo' ? {ok:true,json:async()=>demo} : {ok:false,json:async()=>({detail:'Could not resolve airport coordinates: KSFO, KSBA, KLAX'})}));
 render(<App/>);
 await userEvent.click(screen.getByRole('button',{name:/load demo/i}));
 expect(await screen.findByText('DEMO DATA')).toBeInTheDocument();
 expect(fetch.mock.calls[0][0]).toBe('/api/demo');
});

test('plain text server errors show a useful briefing message', async()=>{
 fetch.mockResolvedValue({ok:false,status:500,headers:{get:()=> 'text/plain'},text:async()=> 'Internal Server Error'});
 render(<App/>); await userEvent.click(screen.getByRole('button',{name:/build briefing/i}));
 expect(await screen.findByRole('alert')).toHaveTextContent(/server could not build the briefing/i);
});

test('a live briefing enables a grounded Gemini question', async()=>{
 const live={...demo,mode:'live'};
 fetch.mockResolvedValueOnce({ok:true,headers:{get:()=> 'application/json'},json:async()=>live})
   .mockResolvedValueOnce({ok:true,headers:{get:()=> 'application/json'},json:async()=>({text:'Wind is reported at KSFO [one].',generated_at:live.generated_at})});
 render(<App/>); await userEvent.click(screen.getByRole('button',{name:/build briefing/i}));
 await userEvent.type(await screen.findByRole('textbox',{name:/question about this briefing/i}),'What is the wind at KSFO?');
 await userEvent.click(screen.getByRole('button',{name:/ask gemini/i}));
 await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(2));
 const body=JSON.parse(fetch.mock.calls[1][1].body);
 expect(body.question).toBe('What is the wind at KSFO?');
 expect(screen.getByText(/Wind is reported at KSFO/)).toBeInTheDocument();
});
