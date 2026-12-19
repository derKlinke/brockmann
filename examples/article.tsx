import * as React from "react";
import { Grid, MediumSpace, TypoBody, TypoCaption, TypoFigure, TypoH1, TypoMeta, TypoRoot } from "@derklinke/brockmann";

export function Article() {
    return (
        <TypoRoot as="article" data-brockmann-rhythm="">
            <Grid>
                <Grid.Item columnSpan={{ base: "full", md: 3 }}>
                    <TypoH1>Field notes</TypoH1>
                    <TypoBody>
                        A row of trees runs along the water. The branches touch above a narrow path and leave a strip of
                        sky above the river. On the other bank the path climbs past the old bridge and turns back
                        towards the station.
                    </TypoBody>
                    <TypoBody>
                        Follow the <a href="#map">marked path</a> to the river.
                    </TypoBody>
                </Grid.Item>
                <Grid.Item as="aside" columnSpan={{ base: "full", md: 2 }}>
                    <TypoMeta>Walk 03</TypoMeta>
                    <TypoCaption>South bank, early morning</TypoCaption>
                </Grid.Item>
                <MediumSpace />
                <Grid.Item columnSpan="full" id="map">
                    <TypoFigure
                        src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='321'%3E%3Cpath d='M0 42Q345 401 800 101' stroke='%23667986' stroke-width='26' fill='none'/%3E%3C/svg%3E"
                        width={800}
                        height={321}
                        alt="The path bends south, then east."
                        caption="The river path"
                    />
                </Grid.Item>
            </Grid>
        </TypoRoot>
    );
}
